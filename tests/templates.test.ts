import assert from "node:assert/strict"
import test from "node:test"
import { extractTemplateVariables, renderTemplateText } from "../lib/templates/render"

test("renderTemplateText substitutes supplied values and keeps unknown placeholders", () => {
  const body = "Hi {{client_name}}, invoice {{invoice_number}} for {{amount}} is due {{due_date}}."
  const rendered = renderTemplateText(body, { client_name: "Acme", amount: "₹100" })
  assert.equal(rendered, "Hi Acme, invoice {{invoice_number}} for ₹100 is due {{due_date}}.")
})

test("renderTemplateText tolerates spacing inside placeholders", () => {
  assert.equal(renderTemplateText("{{client_name}} / {{  client_name  }}", { client_name: "Acme" }), "Acme / Acme")
})

test("extractTemplateVariables lists unique names in first-use order", () => {
  assert.deepEqual(extractTemplateVariables("{{b}} {{a}} {{b}} {{ c_d }} plain"), ["b", "a", "c_d"])
  assert.deepEqual(extractTemplateVariables("no placeholders"), [])
})

test("uppercase or malformed placeholders are not variables", () => {
  assert.deepEqual(extractTemplateVariables("{{Client_Name}} {{1abc}} {{}} {{a b}}"), [])
  assert.equal(renderTemplateText("{{Client_Name}}", { Client_Name: "X" }), "{{Client_Name}}")
})
