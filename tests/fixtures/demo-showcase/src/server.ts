import express from "express";
import { createUser, listUsers } from "./services/users";

const app = express();

app.get("/api/users", listUsers);
app.post("/api/users", () => createUser("New user"));
