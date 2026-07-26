.PHONY: install queue explorer chunk test build verify

install:
	npm install

queue:
	npm run dev:queue

explorer:
	npm run dev:explorer

chunk:
	npm run dev:chunk

test:
	npm run test

build:
	npm run build

verify:
	npm run verify
