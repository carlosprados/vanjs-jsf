/// <reference types="vite/client" />
import van from "vanjs-core";
import { jsform, type JsfConfig } from "./index.js";
import "./jsf-defaults.css";
import "pikaday/css/pikaday.css";

const { div, h1, h2, p, pre, button, label, input } = van.tags;

const petSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    has_pet: {
      title: "Has Pet",
      description: "Do you have a pet?",
      oneOf: [
        { title: "Yes", const: "yes" },
        { title: "No", const: "no" },
      ],
      "x-jsf-presentation": { inputType: "radio" },
      type: "string",
    },
    pet_name: {
      title: "Pet's name",
      description: "What's your pet's name?",
      "x-jsf-presentation": { inputType: "text" },
      type: "string",
    },
    pet_age: {
      title: "Pet's age",
      description: "What's your pet's age? With more than 5 years, we need to know more about your pet.",
      "x-jsf-presentation": { inputType: "number" },
      type: "number",
      default: 1,
    },
    dietary_needs: {
      title: "Dietary needs",
      description: "What are your pet's dietary needs?",
      "x-jsf-presentation": { inputType: "textarea", rows: 5, columns: 50 },
      type: "string",
    },
  },
  required: ["has_pet"],
  "x-jsf-order": ["has_pet", "pet_name", "pet_age", "dietary_needs"],
  allOf: [
    {
      if: { properties: { has_pet: { const: "yes" } }, required: ["has_pet"] },
      then: { required: ["pet_age", "pet_name"] },
      else: { properties: { pet_age: false, pet_name: false } },
    },
    {
      if: { properties: { has_pet: { const: "yes" }, pet_age: { minimum: 5 } }, required: ["pet_age"] },
      then: { required: ["dietary_needs"] },
      else: { properties: { dietary_needs: false } },
    },
  ],
};

/** One field of every type the library renders. */
const allTypesSchema = {
  type: "object",
  properties: {
    name: { type: "string", title: "Name", maxLength: 40, "x-jsf-presentation": { placeholder: "Ada Lovelace" } },
    email: { type: "string", format: "email", title: "Email" },
    website: { type: "string", title: "Website", "x-jsf-presentation": { inputType: "url", placeholder: "https://" } },
    phone: { type: "string", title: "Phone", "x-jsf-presentation": { inputType: "tel" } },
    secret: { type: "string", title: "Password", "x-jsf-presentation": { inputType: "password" } },
    age: { type: "integer", title: "Age", minimum: 0, maximum: 130 },
    volume: { type: "integer", title: "Volume", minimum: 0, maximum: 10, default: 5, "x-jsf-presentation": { inputType: "range" } },
    accent: { type: "string", title: "Accent colour", "x-jsf-presentation": { inputType: "color" } },
    born: { type: "string", format: "date", title: "Birth date (native)" },
    start: { type: "string", title: "Start date (Pikaday)", "x-jsf-presentation": { inputType: "date", picker: "pikaday" } },
    meeting: { type: "string", title: "Meeting", "x-jsf-presentation": { inputType: "datetime-local" } },
    alarm: { type: "string", title: "Alarm", "x-jsf-presentation": { inputType: "time" } },
    priority: { type: "string", title: "Priority (enum)", enum: ["low", "medium", "high"] },
    weekdays: { type: "array", title: "Weekdays (items.enum)", items: { type: "string", enum: ["mon", "tue", "wed", "thu", "fri"] } },
    plan: {
      type: "string", title: "Plan",
      oneOf: [{ const: "free", title: "Free" }, { const: "pro", title: "Pro" }, { const: "team", title: "Team" }],
      "x-jsf-presentation": { inputType: "select", placeholder: "Choose a plan" },
    },
    size: {
      type: "number", title: "Size",
      oneOf: [{ const: 1, title: "Small" }, { const: 2, title: "Medium" }, { const: 3, title: "Large" }],
      "x-jsf-presentation": { inputType: "radio" },
    },
    terms: { type: "boolean", const: true, title: "I accept the terms", "x-jsf-presentation": { inputType: "checkbox" } },
    newsletter: { type: "boolean", title: "Newsletter", "x-jsf-presentation": { inputType: "checkbox", variant: "switch" } },
    tags: {
      type: "array", title: "Tags",
      items: { anyOf: [{ const: "iot", title: "IoT" }, { const: "ai", title: "AI" }, { const: "edge", title: "Edge" }] },
    },
    ports: { type: "array", title: "Ports", minItems: 1, items: { type: "integer" } },
    contacts: {
      type: "array", title: "Contacts",
      items: {
        type: "object",
        properties: {
          who: { type: "string", title: "Who" },
          channel: { type: "string", title: "Channel", oneOf: [{ const: "phone", title: "Phone" }, { const: "mail", title: "Email" }] },
          mail: { type: "string", format: "email", title: "Email" },
        },
        required: ["who"],
        // Each contact shows its email field only when its own channel is "mail".
        allOf: [{
          if: { properties: { channel: { const: "mail" } }, required: ["channel"] },
          then: { required: ["mail"] },
          else: { properties: { mail: false } },
        }],
      },
      "x-jsf-presentation": { addFieldText: "+ Add contact" },
    },
    address: {
      type: "object", title: "Address",
      properties: {
        street: { type: "string", title: "Street" },
        city: { type: "string", title: "City" },
      },
      required: ["street"],
    },
    bio: { type: "string", title: "Bio", "x-jsf-presentation": { inputType: "textarea", rows: 3 } },
    config: { type: "string", title: "Config (JSON)", "x-jsf-presentation": { inputType: "code", codemirrorType: "json" } },
    upload: { type: "string", title: "Upload", "x-jsf-presentation": { inputType: "file", accept: ".csv,.json", maxSizeMB: 2 } },
    token: { type: "string", title: "Token", default: "abc123", "x-jsf-presentation": { inputType: "hidden" } },
  },
  required: ["name", "email", "terms", "address"],
};

const Demo = (title: string, schema: object, initialValues: Record<string, unknown> = {}) => {
  const config: JsfConfig = { initialValues };
  const isValid = van.state(false);
  const values = van.state("{}");
  const formEl = jsform(
    {
      schema,
      config,
      isValid,
      onchange: () => { values.val = JSON.stringify(config.formValues, null, 2); },
      onsubmit: () => { values.val = JSON.stringify(config.formValues, null, 2); },
    },
    button({ type: "submit" }, "Submit"),
    button({ type: "button", onclick: () => formEl.jsf.reset() }, "Reset"),
  );
  // Values also change without a DOM change event (file read, list add/remove): poll for the demo.
  setInterval(() => { values.val = JSON.stringify(config.formValues, null, 2); }, 300);
  return div({ class: "demo" },
    h2(title),
    div({ class: "demo-grid" },
      formEl,
      div(
        label(input({ type: "checkbox", disabled: true, checked: isValid }), " valid"),
        pre({ id: `${title.replace(/\W/g, "")}-values` }, values),
      ),
    ),
  );
};

const dark = van.state(matchMedia("(prefers-color-scheme: dark)").matches);
van.derive(() => { document.documentElement.dataset.theme = dark.val ? "dark" : "light"; });

van.add(
  document.body,
  button({ id: "theme-toggle", type: "button", onclick: () => { dark.val = !dark.val; } },
    () => (dark.val ? "☀ Light" : "☾ Dark")),
  h1("json-schema-form + VanJS"),
  p("Every field type vanjs-jsf renders, with the values and validity it reports."),
  Demo("Conditional fields", petSchema, { pet_name: "Simon" }),
  Demo("All input types", allTypesSchema),
);
