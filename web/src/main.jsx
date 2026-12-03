import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./standalone-ui.css";
import "./components/JsonPane.css";
import "./th-bridge.css";
import "./top-menu/top-menu.css";
import "./components/VerifyMark.css";
import "./components/JsonPane.css";
import "./app.css";

createRoot(document.getElementById("root")).render(<App />);
