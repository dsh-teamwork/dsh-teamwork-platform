package agentops

import (
	"path"
	"regexp"
	"strings"
)

const (
	MaxVersionSize = 64 << 20
	MaxFiles       = 255
	MaxFileSize    = 32 << 20
)

// types is every extension an artifact may hold and the type it is served as.
// Anything else is refused: an artifact is an artifact, not a file share.
var types = map[string]string{
	".html": "text/html; charset=utf-8", ".htm": "text/html; charset=utf-8",
	".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
	".json": "application/json", ".map": "application/json",
	".md": "text/markdown; charset=utf-8", ".txt": "text/plain; charset=utf-8", ".csv": "text/csv; charset=utf-8",
	".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
	".gif": "image/gif", ".webp": "image/webp", ".avif": "image/avif", ".ico": "image/x-icon",
	".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf", ".otf": "font/otf",
	".mp3": "audio/mpeg", ".wav": "audio/wav", ".mp4": "video/mp4", ".webm": "video/webm",
	".wasm": "application/wasm",
}

var segment = regexp.MustCompile(`^[A-Za-z0-9_-][A-Za-z0-9._-]*$`)

// ValidArtifactPath is a relative, slash-separated path of plain names: no empty,
// "." or ".." segment, and no hidden file.
func ValidArtifactPath(p string) bool {
	if p == "" || len(p) > 255 {
		return false
	}
	for _, s := range strings.Split(p, "/") {
		if !segment.MatchString(s) {
			return false
		}
	}
	return true
}

func ArtifactType(name string) (string, bool) {
	ct, ok := types[strings.ToLower(path.Ext(name))]
	return ct, ok
}
