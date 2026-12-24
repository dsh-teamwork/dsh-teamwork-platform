package httpapi

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/url"
	"strings"
)

// Decorate the tool result, not the underlying API or any user-provided data.
// Keep team_list an array and preserve exact numbers in shared records.
func toolLinks(appURL, name string, args toolArgs, body []byte) (string, error) {
	var value any
	dec := json.NewDecoder(bytes.NewReader(body))
	dec.UseNumber()
	if err := dec.Decode(&value); err != nil {
		return "", err
	}
	teams := strings.TrimRight(appURL, "/") + "/teams/"
	team := teams + url.PathEscape(args.optional("teamId"))
	knowledge := team + "/knowledge"
	pages := team + "/artifacts"
	loops := team + "/loops"
	obj, _ := value.(map[string]any)
	if obj == nil && name != "team_list" {
		return "", fmt.Errorf("unexpected response shape from %s", name)
	}
	id := func(item map[string]any) string { return url.PathEscape(toolArgs(item).optional("id")) }
	items := func(list any, visit func(map[string]any)) {
		rows, _ := list.([]any)
		for _, row := range rows {
			if item, ok := row.(map[string]any); ok {
				visit(item)
			}
		}
	}
	linkList := func(key, base string) {
		items(obj[key], func(row map[string]any) { row["url"] = base + "/" + id(row) })
	}
	if obj != nil {
		obj["teamId"] = args.optional("teamId")
	}
	switch name {
	case "team_list":
		items(value, func(row map[string]any) { row["url"] = teams + id(row) + "/home" })
	case "team_members":
		value = map[string]any{"teamId": obj["teamId"], "members": obj["members"], "url": team + "/home"}
	case "team_status":
		delete(obj, "members")
		obj["url"] = team + "/home"
	case "knowledge_tree":
		obj["url"] = knowledge
		items(obj["spaces"], func(space map[string]any) {
			space["url"] = knowledge + "/spaces/" + id(space)
			items(space["folders"], func(folder map[string]any) { folder["url"] = space["url"] })
			items(space["documents"], func(doc map[string]any) { doc["url"] = knowledge + "/" + id(doc) })
		})
	case "knowledge_search":
		obj["url"] = knowledge
		items(obj["results"], func(row map[string]any) { row["teamId"] = obj["teamId"] })
		linkList("results", knowledge)
	case "knowledge_read", "knowledge_rename":
		link := knowledge + "/" + id(obj)
		if v, ok := args["version"].(json.Number); ok {
			link += "?version=" + url.QueryEscape(v.String())
		}
		obj["url"] = link
	case "knowledge_update", "knowledge_create":
		if obj["state"] == "accepted" {
			obj["url"] = knowledge + "/" + url.PathEscape(toolArgs(obj).optional("documentId"))
		} else {
			obj["url"] = knowledge + "/proposals/" + id(obj)
		}
	case "artifact_list":
		obj["list"] = "mine"
		if list := args.optional("list"); list != "" {
			obj["list"] = list
		}
		obj["url"] = pages
		linkList("artifacts", pages)
	case "artifact_read", "artifact_create", "artifact_update":
		obj["url"] = pages + "/" + id(obj)
	case "artifact_state_dictionary", "artifact_state_get", "artifact_state_query", "artifact_state_put":
		obj["artifactId"] = args.optional("artifactId")
		if version, ok := args["version"]; ok {
			obj["version"] = version
		}
		obj["url"] = pages + "/" + url.PathEscape(args.optional("artifactId"))
	case "loop_list":
		obj["url"] = loops
		linkList("loops", loops)
	case "loop_read":
		obj["url"] = loops + "/" + id(obj)
	case "loop_draft_list":
		obj["url"] = loops
		linkList("drafts", loops+"/drafts")
	case "loop_draft_request", "loop_draft_reply":
		obj["url"] = loops + "/drafts/" + id(obj)
	}
	result, err := json.Marshal(value)
	return string(result), err
}
