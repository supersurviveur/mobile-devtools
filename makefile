WEB_EXT=npx web-ext

build: eruda.js
	$(WEB_EXT) build --overwrite-dest

lint: eruda.js
	$(WEB_EXT) lint -i eruda.js

upload: lint
	read -p "Enter API key:" API_KEY; \
	read -p "Enter API secret:" API_SECRET; \
	$(WEB_EXT) sign --channel listed --api-key $$API_KEY --api-secret $$API_SECRET --amo-metadata metadata.json

test: eruda.js
	$(WEB_EXT) run --start-url https://example.com

eruda.js:
	curl https://cdn.jsdelivr.net/npm/eruda > eruda.js

clean:
	rm -f eruda.js
	rm -rf web-ext-artifacts
