package team

import (
	"context"
	_ "embed"
	"encoding/json"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// The starter set (docs/tech/team-catalogue.md, "Publishing and importing"):
// items the server ships, reviewed here, that an admin imports into the
// team's name or a member starts a preset of their own from. Each entry's
// words are given in every locale and written into the team in the reader's
// language when it is imported; from then on the item is the team's, and
// improving the file changes no team's copy. An import is an ordinary
// publication (POST /configs), so it passes the same validation.
//
//go:embed starter.json
var starterCopy []byte

// StarterItem is one entry of the starter set in one language.
type StarterItem struct {
	ID string `json:"id"`
	// Kind is the configuration kind the import publishes.
	Kind string `json:"kind"`
	Name string `json:"name"`
	// Area and Persona describe it on its card; they are not published.
	Area    string          `json:"area"`
	Persona string          `json:"persona"`
	Data    wire.PresetData `json:"data"`
}

// Starter is the starter set in locale (anything not in wire.Locales reads
// English), for a member of the team.
func (s *Service) Starter(ctx context.Context, userID, teamID, locale string) ([]StarterItem, error) {
	if _, err := s.RequireMembership(ctx, userID, teamID, false); err != nil {
		return nil, err
	}
	return starterSet(locale)
}

func starterSet(locale string) ([]StarterItem, error) {
	var file struct {
		Items []struct {
			ID, Kind, Avatar, Sandbox                                         string
			RequiredTools, OptionalTools                                      []string
			Area, Persona, Name, Description, OutputDescription, SystemPrompt map[string]string
		}
	}
	if err := json.Unmarshal(starterCopy, &file); err != nil {
		return nil, err
	}
	if !wire.IsLocale(locale) {
		locale = "en"
	}
	items := make([]StarterItem, 0, len(file.Items))
	for _, item := range file.Items {
		items = append(items, StarterItem{
			ID: item.ID, Kind: item.Kind, Name: item.Name[locale], Area: item.Area[locale], Persona: item.Persona[locale],
			Data: wire.PresetData{
				Avatar: item.Avatar, Description: item.Description[locale], OutputDescription: item.OutputDescription[locale],
				SystemPrompt: item.SystemPrompt[locale], RequiredTools: item.RequiredTools, OptionalTools: item.OptionalTools,
				PluginDependencies: []wire.PluginDependency{}, Skills: []wire.AssetRef{}, McpServers: []wire.AssetRef{}, Sandbox: item.Sandbox,
			},
		})
	}
	return items, nil
}
