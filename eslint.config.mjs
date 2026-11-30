import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

/**
 * Layer boundaries (Stage 2 §2), enforced with the built-in no-restricted-imports rule.
 * Flat config: when several blocks match a file, the last one wins for a rule, so each
 * layer's block lists *all* of its restrictions (including the Writer rule).
 */

const both = (p) => [`@/${p}`, `@/${p}/**`, `**/${p}`, `**/${p}/**`];

// Writers may only be used by src/actions (confirmed writes) and the composition root.
const writerRestriction = [
  { name: "@/connectors/helpdesk/types", importNames: ["HelpDeskWriter"], message: "Writers are only used in src/actions after a confirmed preview." },
  { name: "@/connectors/kb/types", importNames: ["KnowledgeBaseWriter"], message: "Writers are only used in src/actions after a confirmed preview." },
];

const layer = (files, patterns) => ({
  files,
  rules: {
    "no-restricted-imports": ["error", { paths: writerRestriction, patterns }],
  },
});

const adapters = { group: [...both("connectors/mock"), ...both("connectors/application/generic")], message: "Import connector interfaces, not adapters. Adapters are chosen in src/config/wiring.ts." };

const config = [
  ...nextVitals,
  ...nextTs,
  { ignores: [".next/**", "node_modules/**", "next-env.d.ts", "drizzle/**", "data/**"] },
  {
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", destructuredArrayIgnorePattern: "^_" }],
    },
  },

  // Default for everything under src: no Writers outside actions.
  layer(["src/**/*.{ts,tsx}"], []),

  // domain: pure types and schemas.
  layer(["src/domain/**/*.ts"], [
    { group: [...both("connectors"), ...both("ai"), ...both("guardrails"), ...both("actions"), ...both("db"), ...both("log"), ...both("scope"), ...both("seed"), ...both("app"), ...both("ui"), ...both("config")], message: "domain must not depend on other layers." },
  ]),

  // connectors: may use domain, scope, seed (mocks) and their own shared helpers.
  {
    files: ["src/connectors/**/*.ts"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [{ group: [...both("ai"), ...both("guardrails"), ...both("actions"), ...both("db"), ...both("log"), ...both("app"), ...both("ui")], message: "connectors import only domain, scope and seed." }],
      }],
    },
  },

  // ai and guardrails: connector interfaces only; never adapters, Writers or the UI.
  layer(["src/ai/**/*.ts", "src/guardrails/**/*.ts"], [
    adapters,
    { group: [...both("actions"), ...both("app"), ...both("ui"), ...both("db")], message: "ai/guardrails must not depend on actions, UI or the database directly." },
  ]),

  // UI: talks to services, never to connectors, ai internals or the database.
  layer(["src/app/**/*.{ts,tsx}", "src/ui/**/*.{ts,tsx}"], [
    { group: [...both("connectors"), ...both("ai"), ...both("guardrails"), ...both("db"), ...both("log"), ...both("seed")], message: "UI imports services (src/services), not lower layers." },
  ]),

  // actions and the composition root may use Writers and adapters.
  { files: ["src/actions/**/*.ts", "src/config/wiring.ts"], rules: { "no-restricted-imports": "off" } },

  // Tests may wire real mock adapters to exercise the layer under test.
  { files: ["src/**/*.test.ts"], rules: { "no-restricted-imports": "off" } },
];

export default config;
