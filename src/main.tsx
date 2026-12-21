import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { ProfileProvider } from "@/context/ProfileContext";
import { AssetLoadingLockProvider } from "@/context/AssetLoadingLockContext";
import { StartupGate } from "@/components/StartupGate";
import "./App.css";

import { installContextMenuSuppression } from "@/lib/contextMenu";

installContextMenuSuppression();

import { ErrorBoundary } from "@/components/ErrorBoundary";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <ProfileProvider>
      <AssetLoadingLockProvider>
        <StartupGate>
          <ErrorBoundary>
            <App />
          </ErrorBoundary>
        </StartupGate>
      </AssetLoadingLockProvider>
    </ProfileProvider>
  </React.StrictMode>,
);
