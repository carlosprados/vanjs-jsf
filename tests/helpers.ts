import van from "vanjs-core";
import { jsform, type JsfConfig } from "../lib/index";

/** VanJS applies reactive updates asynchronously. */
export const settle = () => new Promise((r) => setTimeout(r, 20));

export const mount = (schema: object, extra: Record<string, unknown> = {}) => {
  const config: JsfConfig = (extra.config as JsfConfig) ?? { initialValues: {} };
  const isValid = van.state<boolean | undefined>(undefined);
  const el = jsform({ schema, config, isValid: isValid as never, ...extra });
  document.body.replaceChildren(el);
  return { el, config, isValid };
};

export const field = (el: HTMLElement, name: string) =>
  el.querySelector(`[name="${name}"]`) as HTMLInputElement & HTMLSelectElement & HTMLTextAreaElement;

export const type = (target: HTMLInputElement | HTMLTextAreaElement, value: string) => {
  target.value = value;
  target.dispatchEvent(new Event("input", { bubbles: true }));
};

export const choose = (target: HTMLSelectElement | HTMLInputElement, value?: string | boolean) => {
  if (typeof value === "boolean") (target as HTMLInputElement).checked = value;
  else if (value !== undefined) target.value = value;
  target.dispatchEvent(new Event("change", { bubbles: true }));
};

export const submit = (el: HTMLFormElement) => el.dispatchEvent(new Event("submit", { cancelable: true }));

