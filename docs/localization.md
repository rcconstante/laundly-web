# Regional setup and translations

After a successful preview login or registration, a setup modal appears per role in the local browser or device profile. Enter a team invitation or use `LABAPILOT-DEMO`. The demo creates a separate sample shop and gives the selected role access. Owners can continue to create their own workspace. On an empty owner preview, first-branch setup opens in a modal on Home. The More tab includes Profile, business settings, support, and About. Customers, staff, attendants, and riders can join later from their profile. The demo does not grant platform admin access.

Country comes from the device or browser locale. LabaPilot uses the native currency preference if supported, then the mapped currency for the detected country, then PHP. The preferences screen lets users change these values or restore detection. It uses locale settings without requesting location permission. The app keeps the currency of existing branches and uses the saved preference for a new workspace's first branch. Branches in the same workspace share a currency so reports can add their totals. Existing data without a currency is PHP. There is no currency conversion.

## Edit copy

- The apps use English source messages as lookup keys. Add English revisions to `src/shared/i18n/catalogs/en.json`. Add Filipino text to `fil.json`. The mobile repository contains the same catalogs.
- Preserve named placeholders such as `{currency}` and `{name}` in every translation. Use `t('Amount ({currency})', { currency })` for UI copy containing values. Keep input names, route IDs, and saved business data outside translation.
- Run `node scripts/localize.mjs --source` for the current message inventory and `node scripts/localize.mjs --missing` for keys still using English. The inventory covers registered copy and common validation messages. Some legacy dynamic fragments, printed documents, and legal page bodies still need to be migrated or reviewed.
- A new language needs its own JSON catalog, an entry in the language schema, and registration in `src/shared/i18n/messages.ts` on both apps.

## n8n draft workflow

1. Import `automation/n8n-localization.json` into n8n. Set the Catalog webhook to use a Header Auth credential with the header name `Authorization` and value `Bearer <your workflow token>`.
2. Set the LibreTranslate node URL to your provider's HTTPS `/translate` endpoint. Configure the provider API key in n8n if required. Confirm the provider supports the requested target language. The Filipino catalog is `fil`. The workflow calls LibreTranslate with the Tagalog language code `tl`.
3. Run the webhook in test mode or publish it. Set `LABAPILOT_N8N_WEBHOOK` and `LABAPILOT_N8N_TOKEN` in the environment where the catalog script runs. From the web repository, run `node scripts/localize.mjs --target=fil --sync` to print a draft. Add `--apply` to write the reviewed changes to the catalogs. Existing translations are preserved. When the mobile repository is adjacent, both catalogs are written.
4. Review the wording, placeholder order, and layouts before releasing. The app bundles translations and can render them offline. n8n only receives source UI strings when the script runs.

[Webhook documentation](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/) · [LibreTranslate API](https://docs.libretranslate.com/api/operations/translate/)

The workflow and connector contract are included. A live n8n instance and translation provider credential are still needed. Preview invitations and the first-login flag are local state. Production authentication must store completion per account and validate invitations on the server.
