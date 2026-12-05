function findRule(rules, method, path) {
    return rules.find(rule =>
        rule[0] === method && rule[1].test(path)
    ) || null;
}

function isRoleAllowed(rule, role) {
    return !rule || !rule[2] || rule[2].includes(role);
}

function isAccountAllowed(rule, status) {
    return status === "active" || Boolean(rule && rule[3]);
}

module.exports = {
    findRule,
    isRoleAllowed,
    isAccountAllowed
};
