const test = require("node:test");
const assert = require("node:assert/strict");

const {
    findRule,
    isRoleAllowed,
    isAccountAllowed
} = require("../access");

const rules = [
    ["GET", /^\/api\/restaurants$/, null],
    ["POST", /^\/api\/orders$/, ["customer"]],
    ["GET", /^\/api\/admin\/overview$/, ["admin"]],
    ["GET", /^\/api\/auth\/me$/, ["customer", "restaurant", "rider", "admin"], true]
];

test("allows matching public routes", () => {
    const rule = findRule(rules, "GET", "/api/restaurants");
    assert.ok(rule);
    assert.equal(rule[2], null);
});

test("rejects unknown routes", () => {
    assert.equal(findRule(rules, "GET", "/api/unknown"), null);
});

test("rejects incorrect HTTP methods", () => {
    assert.equal(findRule(rules, "POST", "/api/restaurants"), null);
});

test("allows customer to access customer routes", () => {
    const rule = findRule(rules, "POST", "/api/orders");
    assert.equal(isRoleAllowed(rule, "customer"), true);
});

test("blocks rider from customer routes", () => {
    const rule = findRule(rules, "POST", "/api/orders");
    assert.equal(isRoleAllowed(rule, "rider"), false);
});

test("allows only admin on admin routes", () => {
    const rule = findRule(rules, "GET", "/api/admin/overview");
    assert.equal(isRoleAllowed(rule, "admin"), true);
    assert.equal(isRoleAllowed(rule, "customer"), false);
});

test("allows active accounts", () => {
    assert.equal(isAccountAllowed(rules[1], "active"), true);
});

test("blocks pending accounts on restricted routes", () => {
    assert.equal(isAccountAllowed(rules[1], "pending"), false);
});

test("allows pending accounts on explicitly permitted routes", () => {
    assert.equal(isAccountAllowed(rules[3], "pending"), true);
});
