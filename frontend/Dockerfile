# Dev image for the React SPA (Vite dev server). Production serves the built files (plan 5).
FROM node:26

WORKDIR /app
EXPOSE 5173
CMD ["sh", "-c", "npm ci && npm run dev"]
