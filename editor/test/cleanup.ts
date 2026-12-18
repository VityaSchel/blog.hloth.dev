import { afterAll } from "bun:test";
import { removeSessionRoot } from "./session-fixture";

afterAll(removeSessionRoot);
