package agentops

// Each adapter adds its own identity fields to a fresh property map.
func Cursor() map[string]any {
	return map[string]any{"type": "string", "minLength": 1, "maxLength": 64, "description": "Use the previous next with the same team and query. Omit on the first page; stop when next is empty."}
}

func RecordPath() map[string]any {
	return map[string]any{"type": "string", "description": "Exact record path, e.g. orders/1, not orders/*."}
}

func stateClauses(max int, props map[string]any, required ...string) map[string]any {
	props["field"] = map[string]any{"type": "string", "description": "Data field, e.g. amount or customer.city."}
	item := map[string]any{"type": "object", "additionalProperties": false, "properties": props, "required": append([]string{"field"}, required...)}
	return map[string]any{"type": "array", "maxItems": max, "items": item}
}

func QueryFields() map[string]any {
	return map[string]any{
		"before":     Cursor(),
		"collection": map[string]any{"type": "string", "description": "Collection path, e.g. orders for orders/1."},
		"where": stateClauses(8, map[string]any{
			"op":    map[string]any{"type": "string", "enum": []string{"==", "!=", "<", "<=", ">", ">="}},
			"value": map[string]any{"description": "Match the field type, e.g. 20 for a number."},
		}, "op", "value"),
		"orderBy": stateClauses(2, map[string]any{"dir": map[string]any{"type": "string", "enum": []string{"asc", "desc"}, "default": "asc"}}),
		"limit":   map[string]any{"type": "integer", "minimum": 1, "maximum": 500, "default": 100},
	}
}

func WriteFields() map[string]any {
	return map[string]any{
		"path":    RecordPath(),
		"version": map[string]any{"type": "integer", "minimum": 1, "description": "Current page dictionary version."},
		"rev":     map[string]any{"type": "integer", "minimum": 0, "description": "Latest record revision from get with path; 0 only for creation."},
		"data":    map[string]any{"type": "object", "description": "Full record, not a patch. Preserve unchanged fields."},
	}
}
