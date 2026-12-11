import express from "express";

const app = express();

export function listUsers() {
  return [{ id: 1 }];
}

app.get("/users", listUsers);
app.post("/users", (_request, response) => response.status(201).send());
