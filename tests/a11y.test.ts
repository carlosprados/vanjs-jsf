import { describe, expect, it } from "vitest";
import axe from "axe-core";
import { mount, settle } from "./helpers";

/** One field of every built-in widget, with descriptions, errors and conditions. */
const schema = {
  type: "object",
  properties: {
    name: { type: "string", title: "Name", description: "Full name" },
    email: { type: "string", format: "email", title: "Email" },
    age: { type: "integer", title: "Age", minimum: 0 },
    volume: { type: "integer", title: "Volume", minimum: 0, maximum: 10, "x-jsf-presentation": { inputType: "range" } },
    born: { type: "string", format: "date", title: "Born" },
    bio: { type: "string", title: "Bio", "x-jsf-presentation": { inputType: "textarea" } },
    level: { type: "string", title: "Level", enum: ["low", "high"] },
    size: { type: "string", title: "Size", oneOf: [{ const: "s", title: "S" }, { const: "m", title: "M" }], "x-jsf-presentation": { inputType: "radio" } },
    terms: { type: "boolean", const: true, title: "Terms", "x-jsf-presentation": { inputType: "checkbox" } },
    news: { type: "boolean", title: "News", "x-jsf-presentation": { inputType: "checkbox", variant: "switch" } },
    tags: { type: "array", title: "Tags", items: { type: "string", enum: ["a", "b"] } },
    ports: { type: "array", title: "Ports", minItems: 1, items: { type: "integer" } },
    people: { type: "array", title: "People", items: { type: "object", properties: { n: { type: "string", title: "N" } } } },
    address: { type: "object", title: "Address", properties: { city: { type: "string", title: "City" } } },
    advanced: { type: "object", title: "Advanced", "x-jsf-presentation": { collapsible: true }, properties: { x: { type: "string", title: "X" } } },
    config: { type: "string", title: "Config", "x-jsf-presentation": { inputType: "code", codemirrorType: "json" } },
    upload: { type: "string", title: "Upload", "x-jsf-presentation": { inputType: "file" } },
  },
  required: ["name", "email", "terms"],
};

describe("accessibility", () => {
  it("has no axe violations, before and after errors are shown", async () => {
    const { el } = mount(schema, { config: { initialValues: { people: [{ n: "a" }] } } });
    const audit = async () => {
      // Colour contrast needs real layout and the stylesheet: checked in the browser instead.
      const result = await axe.run(el, { rules: { "color-contrast": { enabled: false } } });
      return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
    };
    expect(await audit()).toEqual([]);
    el.jsf.validate();
    await settle();
    expect(await audit()).toEqual([]);
  }, 20_000);
});
