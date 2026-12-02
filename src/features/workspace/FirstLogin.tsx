"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "../../shared/i18n/LocaleProvider";
import { PreferencesFields } from "../../shared/i18n/PreferencesFields";
import { demoTeamCode, type WorkspaceRole } from "./domain/workspace";
import { route } from "./navigation";
import { commit } from "./store";
import { Section } from "./ui";
import { WorkspaceDialog } from "./WorkspaceDialog";

export function FirstLogin({ role, onBack }: { role: WorkspaceRole; onBack: () => void }) {
  const { preferences, t } = useLocale();
  const [draft, setDraft] = useState(preferences);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const router = useRouter();

  function finish(teamCode: string, requireCode = false) {
    const entered = teamCode.trim();
    if (requireCode && !entered) {
      setError("Enter a team code or choose to continue without one.");
      return;
    }
    const problem = commit({ type: "workspace.onboard", role, code: entered, preferences: draft });
    if (problem) setError(problem);
    else { onBack(); router.replace(route(role)); }
  }

  return <WorkspaceDialog title={t(role === "owner" ? "Set up your workspace" : "Join your laundry team")} onClose={onBack}>
    <form className="work-stack" onSubmit={(event) => { event.preventDefault(); finish(code, true); }}>
      <Section title={t("Team code")} description={t(role === "owner" ? "Use a demo code to open a sample workspace." : "Enter the team code from your laundry business.")}>
        <div className="work-form"><label><span>{t("Team code")}</span><input autoCapitalize="characters" autoComplete="off" spellCheck={false}
          maxLength={150} value={code} onChange={(event) => { setCode(event.target.value); setError(""); }} /></label></div>
        <p>{t("Demo team code")} · <strong>{demoTeamCode}</strong></p>
        <button className="work-button secondary" type="button" onClick={() => { setCode(demoTeamCode); setError(""); }}>{t("Try the demo code")}</button>
        {error && <p className="work-error" role="alert">{t(error)}</p>}
      </Section>
      <PreferencesFields value={draft} onChange={setDraft} />
      <div className="work-actions">
        <button className="work-button" type="submit">{t("Continue with team code")}</button>
        <button className="work-button secondary" type="button" onClick={() => finish("")}>{t(role === "owner" ? "Set up my own workspace" : "Join later")}</button>
      </div>
    </form>
  </WorkspaceDialog>;
}
