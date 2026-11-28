# Glimmerglide – common tasks. Only Node.js (>= 20.11) is needed for
# everything except `make e2e` (which installs Playwright via npm).

PORT ?= 8000
HOST ?= localhost
FEATURES ?= snow
COUNT ?= 3

.DEFAULT_GOAL := help
.PHONY: help run build test levels check e2e install idea icons clean sounds

help: ## Show this help
	@grep -E '^[a-z0-9-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  make %-8s %s\n", $$1, $$2}'

run: build ## Build and start a local web server (http://localhost:8000)
	@PORT=$(PORT) HOST=$(HOST) node tools/serve.mjs

build: ## Build the site into dist/
	@node tools/build.mjs

test: ## Run the unit tests (rules, solver, levels, translations)
	@node --test tests/*.test.mjs

levels: ## Validate and solve every level, print par values
	@node tools/check-levels.mjs

check: test levels build ## Everything CI checks without a browser

node_modules: package.json package-lock.json
	@npm ci --no-fund --no-audit
	@touch node_modules

install: node_modules ## Install the browser-test dependencies

e2e: node_modules ## Run the browser tests (set PLAYWRIGHT_CHANNEL=chrome to use Google Chrome)
	@node --test --test-concurrency=1 tests/e2e/*.test.mjs

sounds: node_modules ## Render every sound effect to sounds-preview/*.wav and print their levels
	@node tools/render-sounds.mjs

idea: ## Propose new levels, e.g. make idea FEATURES=arrows,cracked COUNT=5
	@node tools/generate-levels.mjs --features $(FEATURES) --count $(COUNT)

icons: ## Re-render the PNG icons from the SVG sources (needs rsvg-convert)
	@./tools/make-icons.sh

clean: ## Remove build output
	@rm -rf dist sounds-preview
