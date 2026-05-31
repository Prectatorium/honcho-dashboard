# Honcho Dashboard — build and deploy helpers
#
# Usage:
#   make build     — build SvelteKit output to build/
#   make deploy    — build + nginx reload (for code changes)
#   make rebuild   — build + full container restart (rare)

.PHONY: build deploy rebuild

build:
	npx vite build

deploy: build
	docker exec honcho-deploy_honcho-dashboard_1 nginx -s reload 2>/dev/null || \
		(echo "WARN: nginx reload failed. Run: docker-compose restart honcho-dashboard")
	@echo "Dashboard updated at http://localhost:3000"

rebuild: build
	cd ~/honcho-deploy && docker-compose restart honcho-dashboard
	@echo "Dashboard restarted at http://localhost:3000"
