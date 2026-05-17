PLUGIN_ID := obsidian-flash-cards
PLUGIN_DIR := $(CURDIR)/plugin
BIN_DIR := $(CURDIR)/bin
OBSIDIAN_FOLDER ?= /Users/raysouz/Library/Mobile Documents/iCloud~md~obsidian/Documents
DEPLOY_DIR := $(OBSIDIAN_FOLDER)/.obsidian/plugins/$(PLUGIN_ID)

.PHONY: install build dev deploy clean

install:
	npm --prefix "$(PLUGIN_DIR)" install

build:
	mkdir -p "$(BIN_DIR)"
	npm --prefix "$(PLUGIN_DIR)" run build
	cp "$(PLUGIN_DIR)/manifest.json" "$(BIN_DIR)/manifest.json"
	cp "$(PLUGIN_DIR)/styles.css" "$(BIN_DIR)/styles.css"
	cp "$(PLUGIN_DIR)/versions.json" "$(BIN_DIR)/versions.json"

dev:
	mkdir -p "$(BIN_DIR)"
	cp "$(PLUGIN_DIR)/manifest.json" "$(BIN_DIR)/manifest.json"
	cp "$(PLUGIN_DIR)/styles.css" "$(BIN_DIR)/styles.css"
	cp "$(PLUGIN_DIR)/versions.json" "$(BIN_DIR)/versions.json"
	npm --prefix "$(PLUGIN_DIR)" run dev

deploy: build
	mkdir -p "$(DEPLOY_DIR)"
	cp "$(BIN_DIR)/main.js" "$(DEPLOY_DIR)/main.js"
	cp "$(BIN_DIR)/manifest.json" "$(DEPLOY_DIR)/manifest.json"
	cp "$(BIN_DIR)/styles.css" "$(DEPLOY_DIR)/styles.css"
	cp "$(BIN_DIR)/versions.json" "$(DEPLOY_DIR)/versions.json"
	@echo "Plugin deployed to $(DEPLOY_DIR)"

clean:
	rm -f "$(BIN_DIR)/main.js" "$(BIN_DIR)/manifest.json" "$(BIN_DIR)/styles.css" "$(BIN_DIR)/versions.json"
