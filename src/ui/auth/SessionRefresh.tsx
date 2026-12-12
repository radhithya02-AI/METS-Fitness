"use client";

import { useEffect } from "react";
import { authClient } from "./auth-client";

/**
 * Renews the session cookie once per app load. API calls extend the session in the database but
 * don't reset the cookie's expiry, so without this a daily user would be signed out after 30 days.
 */
export function SessionRefresh() {
  useEffect(() => void authClient().refreshSession(), []);
  return null;
}
