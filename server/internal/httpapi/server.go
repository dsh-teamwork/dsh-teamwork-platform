// Package httpapi is the HTTP surface: the API the console and the DSH plugin
// call, and the public pages and the console (package web) for every other
// path.
package httpapi

import (
	"context"
	"log/slog"
	"net"
	"net/http"
	"strings"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/edition"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/artifacts"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/auth"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/config"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/gateway"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/knowledge"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/loops"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/team"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/usage"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/web"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// Server holds what the handlers need.
type Server struct {
	stateRoutes      int
	Capabilities     edition.Capabilities
	AttentionReaders map[string]edition.AttentionCounts
	SignOutHandlers  []func(context.Context, *edition.Identity) error
	ManageRoot       bool
	Config           config.Config
	Auth             *auth.Service
	Team             *team.Service
	Gateway          *gateway.Gateway
	Usage            *usage.Service
	Artifacts        *artifacts.Service
	Knowledge        *knowledge.Service
	Loops            *loops.Service
	Mailer           auth.Mailer  // where SMTP_URL is set
	Google           *auth.Google // where the Google door is configured
	Web              http.Handler
	// Mux, when set, is the router Handler adds its routes to: one a closed
	// edition has already added its own to (server/edition).
	Mux *http.ServeMux
	// Subdomains are the handlers of whole domains' subdomains, by domain
	// (edition.Host.ServeSubdomains).
	Subdomains map[string]http.Handler
}

// handler is a route that answers with an error instead of writing one.
type handler func(w http.ResponseWriter, r *http.Request) error

func (s *Server) route(h handler, write bool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if write && !s.sameOrigin(r) {
			fail(w, r, wire.E(http.StatusForbidden, "cross_origin"))
			return
		}
		if write && s.Team != nil && s.Team.Content != nil {
			ctx, err := s.Team.Content.Admit(r.Context(), r.PathValue("teamId"))
			if err != nil {
				fail(w, r, err)
				return
			}
			r = r.WithContext(ctx)
		}
		if err := h(w, r); err != nil {
			fail(w, r, err)
		}
	}
}

// Handler is every route.
func (s *Server) Handler() http.Handler {
	if s.Usage == nil && s.Team != nil {
		s.Usage = &usage.Service{DB: s.Team.DB, AppURL: s.Config.AppURL}
	}
	if s.Gateway != nil && s.Gateway.Usage == nil {
		s.Gateway.Usage = s.Usage
	}
	mux := s.Mux
	if mux == nil {
		mux = http.NewServeMux()
	}
	get := func(pattern string, h handler) { mux.HandleFunc("GET "+pattern, s.route(h, false)) }
	post := func(pattern string, h handler) { mux.HandleFunc("POST "+pattern, s.route(h, true)) }
	write := func(method, pattern string, h handler) { mux.HandleFunc(method+" "+pattern, s.route(h, true)) }

	get("/api/auth/session", s.session)
	post("/api/auth/password/sign-in", s.passwordSignIn)
	post("/api/auth/password/change", s.changePassword)
	post("/api/auth/sign-out", s.signOut)
	// The language picker is the management console's too (docs/tech/system-management.md).
	post("/api/locale", s.chooseLocale)
	if s.Config.ServiceRole != "manage" {
		post("/api/auth/setup", s.setup)
		post("/api/auth/plugin/code", s.pluginCode)
	}
	post("/api/auth/email/send", s.sendCode)
	post("/api/auth/email/verify", s.verifyCode)
	get("/api/auth/google", s.startGoogle)
	get(auth.GoogleCallbackPath, s.googleCallback)
	// No cookie authorizes either: a code is useless without its verifier, and
	// a revocation needs the token it revokes, so any client may call them from
	// anywhere, Origin or not.
	if s.Config.ServiceRole != "manage" {
		mux.HandleFunc("POST /api/auth/plugin/token", s.route(s.pluginToken, false))
		mux.HandleFunc("DELETE /api/auth/plugin/token", s.route(s.revokePluginToken, false))
		// MCP clients: the OAuth server that signs them in and the endpoint
		// they call (ADR 0108).
		s.oauthRoutes(mux)

		post("/api/teams", s.createTeam)
		post("/api/teams/{teamId}/providers", s.createProvider)
		post("/api/teams/{teamId}/configs", s.createConfig)
		get("/api/teams", s.listTeams)
		get("/api/teams/{teamId}", s.getTeam)
		write("DELETE", "/api/teams/{teamId}", s.deleteTeam)
		write("PUT", "/api/teams/{teamId}/name", s.setTeamName)
		write("PUT", "/api/teams/{teamId}/icon", s.setTeamIcon)
		write("PUT", "/api/teams/{teamId}/icon/picture", s.uploadTeamPicture)
		write("DELETE", "/api/teams/{teamId}/membership", s.leaveTeam)
		get("/api/teams/{teamId}/members/{userId}/activity", s.memberActivity)
		post("/api/teams/{teamId}/members", s.addMember)
		write("DELETE", "/api/teams/{teamId}/members/{userId}", s.removeMember)
		post("/api/teams/{teamId}/members/{userId}/password", s.resetMemberPassword)
		post("/api/teams/{teamId}/members/{userId}/admin", s.handOverAdmin)
		get("/api/teams/{teamId}/invites", s.listInvites)
		post("/api/teams/{teamId}/invites", s.createInvite)
		write("DELETE", "/api/teams/{teamId}/invites/{id}", s.revokeInvite)
		get("/api/teams/{teamId}/gateway-keys", s.listGatewayKeys)
		post("/api/teams/{teamId}/gateway-keys", s.createGatewayKey)
		write("DELETE", "/api/teams/{teamId}/gateway-keys/{keyId}", s.deleteGatewayKey)
		post("/api/invites/redeem", s.redeemInvite)
		get("/api/team-join-requests", s.listJoinRequests)
		write("DELETE", "/api/team-join-requests/{id}", s.cancelJoinRequest)
		get("/api/teams/{teamId}/join-requests", s.listJoinRequests)
		post("/api/teams/{teamId}/join-requests/{id}/{decision}", s.decideJoinRequest)
		get("/api/teams/{teamId}/configs", s.listConfigs)
		get("/api/teams/{teamId}/catalogue", s.catalogue)
		write("PUT", "/api/teams/{teamId}/installs/{configId}", s.install)
		write("DELETE", "/api/teams/{teamId}/installs/{configId}", s.uninstall)
		write("PUT", "/api/teams/{teamId}/recommendations/{configId}", s.recommend)
		write("PATCH", "/api/teams/{teamId}/configs/{id}", s.updateConfig)
		write("DELETE", "/api/teams/{teamId}/configs/{id}", s.deleteConfig)
		get("/api/teams/{teamId}/providers", s.listProviders)
		write("PUT", "/api/teams/{teamId}/providers/{id}", s.updateProvider)
		write("DELETE", "/api/teams/{teamId}/providers/{id}", s.deleteProvider)
		get("/api/teams/{teamId}/model-catalog", s.modelCatalog)
		post("/api/teams/{teamId}/model-metadata/lookup", s.lookupModelMetadata)
		post("/api/teams/{teamId}/providers/check", s.checkProvider)
		get("/api/teams/{teamId}/model-rates/{configId}", s.getModelRate)
		write("PUT", "/api/teams/{teamId}/model-rates/{configId}", s.setModelRate)
		get("/api/teams/{teamId}/summary", s.teamSummary)
		get("/api/teams/{teamId}/usage", s.listUsage)
		get("/api/teams/{teamId}/usage/export", s.exportUsage)
		get("/api/teams/{teamId}/usage/stats", s.usageStats)
		get("/api/teams/{teamId}/budgets", s.getBudgets)
		write("PUT", "/api/teams/{teamId}/budgets", s.setBudget)
		get("/api/teams/{teamId}/budgets/notices", s.listBudgetNotices)
		post("/api/teams/{teamId}/budgets/notices/{noticeId}/retry", s.retryBudgetNotice)
		get("/api/teams/{teamId}/history", s.history)
		post("/api/teams/{teamId}/history/{id}/restore", s.restoreRevision)
		get("/api/teams/{teamId}/history/{id}/export", s.exportRevision)
		post("/api/teams/{teamId}/packages", s.uploadPackage)
		get("/api/teams/{teamId}/packages/{id}", s.packageInfo)
		get("/api/teams/{teamId}/packages/{id}/download", s.downloadPackage)
		post("/api/teams/{teamId}/skill-archives", s.uploadSkill)
		get("/api/teams/{teamId}/skill-archives/{id}/download", s.downloadSkill)
		get("/api/teams/{teamId}/submissions/{id}", s.getSubmission)
		get("/api/teams/{teamId}/submissions", s.listSubmissions)
		get("/api/profile", s.getProfile)
		write("PATCH", "/api/profile", s.updateProfile)
		write("DELETE", "/api/profile", s.deleteAccount)
		write("PUT", "/api/profile/avatar", s.uploadAvatar)
		write("DELETE", "/api/profile/avatar", s.removeAvatar)
		write("PUT", "/api/profile/face", s.setFace)
		get("/api/avatars/{id}", s.serveAvatar)
		get("/api/grants", s.listGrants)
		write("DELETE", "/api/grants", s.revokeGrants)
		write("DELETE", "/api/grants/{id}", s.revokeGrant)
		get("/api/configs", s.configs)
		get("/api/attention", s.attention)
		post("/api/teams/{teamId}/seen", s.markSeen)
		get("/api/llm/teams/{teamId}/models", s.models)
		post("/api/llm/teams/{teamId}/chat/completions", s.completions)
		if s.Knowledge != nil {
			s.knowledgeRoutes(get, post, write)
		}
		if s.Loops != nil {
			s.loopRoutes(get, post, write)
		}
		if s.Artifacts != nil {
			post("/api/teams/{teamId}/artifacts", s.createArtifact)
			post("/api/teams/{teamId}/artifacts/{id}/versions", s.addArtifactVersion)
			get("/api/teams/{teamId}/artifacts", s.listArtifacts)
			get("/api/teams/{teamId}/artifacts/{id}", s.getArtifact)
			post("/api/teams/{teamId}/artifacts/{id}/versions/{n}/view", s.viewArtifact)
			write("PATCH", "/api/teams/{teamId}/artifacts/{id}", s.renameArtifact)
			write("PUT", "/api/teams/{teamId}/artifacts/{id}/sharing", s.shareArtifact)
			post("/api/teams/{teamId}/artifacts/{id}/versions/{n}/restore", s.restoreArtifact)
			post("/api/teams/{teamId}/artifacts/{id}/archive", s.archiveArtifact)
			write("DELETE", "/api/teams/{teamId}/artifacts/permanent/{id}", s.artifactRoute(204, func(r *http.Request, c artifacts.Caller) (any, error) {
				return nil, s.Artifacts.DeletePermanent(r.Context(), c, r.PathValue("teamId"), r.PathValue("id"), r.URL.Query().Get("revision"))
			}))
			write("DELETE", "/api/teams/{teamId}/artifacts/{id}", s.archiveArtifact)
			get("/api/teams/{teamId}/artifacts/{id}/activity", s.artifactRoute(200, func(r *http.Request, c artifacts.Caller) (any, error) {
				return s.Artifacts.Activity(r.Context(), c, r.PathValue("teamId"), r.PathValue("id"))
			}))
			get("/api/teams/{teamId}/artifacts/deleted", s.artifactRoute(200, func(r *http.Request, c artifacts.Caller) (any, error) {
				return s.Artifacts.Deleted(r.Context(), c, r.PathValue("teamId"))
			}))
			post("/api/teams/{teamId}/artifacts/deleted/{id}/restore", s.artifactRoute(204, func(r *http.Request, c artifacts.Caller) (any, error) {
				return nil, s.Artifacts.Undelete(r.Context(), c, r.PathValue("teamId"), r.PathValue("id"))
			}))
			write("DELETE", "/api/teams/{teamId}/artifacts/deleted/{id}", s.artifactRoute(204, func(r *http.Request, c artifacts.Caller) (any, error) {
				return nil, s.Artifacts.Purge(r.Context(), c, r.PathValue("teamId"), r.PathValue("id"), r.URL.Query().Get("revision"))
			}))
			mux.HandleFunc("GET /a/", s.siteArtifacts)
			mux.HandleFunc("GET /_rt/", s.siteArtifacts)
		}

	}

	// An /api or /relay address no route claims answers in the API's shape, not
	// as a page: a client reading JSON gets an error it can read.
	notFound := func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "not_found"})
	}
	mux.HandleFunc("/api/", notFound)
	mux.HandleFunc("/relay/", notFound)
	if s.Web != nil && !s.ManageRoot {
		if s.Config.ServiceRole == "manage" {
			mux.Handle("/", http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				switch r.URL.Path {
				case "/", "/teams":
					http.Redirect(w, r, "/manage/", http.StatusFound)
				case "/sign-in", "/setup", "/password":
					s.Web.ServeHTTP(w, r)
				default:
					if len(r.URL.Path) > 8 && r.URL.Path[:8] == "/assets/" {
						s.Web.ServeHTTP(w, r)
					} else {
						http.NotFound(w, r)
					}
				}
			}))
		} else {
			mux.Handle("/", s.Web)
		}
	}
	// Security headers go on everything, the www/apex redirect included, so the
	// twin host records HSTS too.
	// The content host is an exact host, ahead of any edition's subdomains.
	return recoverer(headers(s.secure(), s.contentHost(subdomains(s.Subdomains, web.CanonicalHost(s.Config.AppURL, mux)))))
}

// subdomains sends a request for a subdomain of one of domains' keys to its
// handler, and every other request to next.
func subdomains(domains map[string]http.Handler, next http.Handler) http.Handler {
	if len(domains) == 0 {
		return next
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		host := strings.ToLower(r.Host)
		if h, _, err := net.SplitHostPort(host); err == nil {
			host = h
		}
		for domain, h := range domains {
			if label, ok := strings.CutSuffix(host, "."+domain); ok && label != "" {
				h.ServeHTTP(w, r)
				return
			}
		}
		next.ServeHTTP(w, r)
	})
}

// headers are the ones every answer carries. HSTS only where APP_URL is
// https, and without `preload`: that is a one-way door, added once the domain
// layout has settled. Framing is refused outright: no page of this site is
// meant to be shown inside another, this one's included.
func headers(secure bool, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		if secure {
			h.Set("Strict-Transport-Security", "max-age=63072000; includeSubDomains")
		}
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Referrer-Policy", "strict-origin-when-cross-origin")
		h.Set("X-Frame-Options", "DENY")
		next.ServeHTTP(w, r)
	})
}

func recoverer(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if v := recover(); v != nil {
				if v == http.ErrAbortHandler {
					panic(v)
				}
				slog.Error("panic", "method", r.Method, "path", r.URL.Path, "panic", v)
				writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "internal_error"})
			}
		}()
		next.ServeHTTP(w, r)
	})
}
