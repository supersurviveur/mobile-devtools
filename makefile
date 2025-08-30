build: eruda.js
	web-ext build --overwrite-dest

lint: eruda.js
	web-ext lint -i eruda.js

upload: lint
	read -p "Enter API key:" API_KEY; \
	read -p "Enter API secret:" API_SECRET; \
	web-ext sign --channel listed --api-key $$API_KEY --api-secret $$API_SECRET --amo-metadata metadata.json

eruda.js:
	curl https://cdn.jsdelivr.net/npm/eruda > eruda.js

clean:
	rm -f eruda.js
	rm -rf web-ext-artifacts
