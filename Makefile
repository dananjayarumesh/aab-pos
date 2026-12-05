COMPOSE=docker compose -f ./.devcontainer/docker-compose.yml
EXEC=${COMPOSE} exec mytillo-pos-backoffice
IMAGE=mytillo-pos-backoffice
API_URL ?= http://localhost:8092/v1

.PHONY: start stop down restart rebuild logs bash install test lint type-check format build image preview

# Dev server with hot reload at http://localhost:5173
start:
	${COMPOSE} up -d ${ARGS}

stop:
	${COMPOSE} stop

down:
	${COMPOSE} down

restart:
	${COMPOSE} restart

rebuild:
	${COMPOSE} build --pull ${ARGS}

logs:
	${COMPOSE} logs -f

bash:
	${EXEC} bash

install:
	${EXEC} npm install ${ARGS}

test:
	${EXEC} npm run test:unit -- --run ${ARGS}

lint:
	${EXEC} npm run lint

type-check:
	${EXEC} npm run type-check

format:
	${EXEC} npm run format

build:
	${EXEC} npm run build

# Production image (nginx). Override the API with: make image API_URL=https://api.example.com/v1
image:
	docker build -f infra/Dockerfile --build-arg VITE_API_BASE_URL=${API_URL} -t ${IMAGE} .

# Serve the production image at http://localhost:8080
preview: image
	docker run --rm -p 8080:8080 ${IMAGE}
