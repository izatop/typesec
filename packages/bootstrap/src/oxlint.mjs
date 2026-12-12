function isBunExpect(sourceCode, callee) {
    const namespace = callee.type === "MemberExpression" && !callee.computed && callee.property.name === "expect";
    const identifier = namespace ? callee.object : callee;
    if (identifier.type !== "Identifier") return false;

    for (let scope = sourceCode.getScope(identifier); scope; scope = scope.upper) {
        const variable = scope.set.get(identifier.name);
        if (!variable) continue;

        const definition = variable.defs[0];
        if (definition?.parent?.source?.value !== "bun:test") return false;
        return namespace
            ? definition.node.type === "ImportNamespaceSpecifier"
            : definition.node.imported?.name === "expect";
    }

    return false;
}

export default {
    meta: {name: "typesec"},
    rules: {
        "no-await-bun-expect": {
            create(context) {
                return {
                    AwaitExpression(node) {
                        const call = node.argument;
                        if (call.type !== "CallExpression" || call.callee.type !== "MemberExpression") return;

                        let chain = call.callee.object;
                        let promiseMatcher = false;
                        while (chain.type === "MemberExpression") {
                            const key = chain.computed ? chain.property.value : chain.property.name;
                            if (key === "resolves" || key === "rejects") promiseMatcher = true;
                            else if (key !== "not") return;
                            chain = chain.object;
                        }

                        if (
                            promiseMatcher &&
                            chain.type === "CallExpression" &&
                            isBunExpect(context.sourceCode, chain.callee)
                        ) {
                            context.report({
                                node,
                                message: "Remove await before bun:test expect(...).resolves or .rejects matchers.",
                            });
                        }
                    },
                };
            },
        },
        "for-braces": {
            create(context) {
                function checkBody({body}) {
                    if (body.type !== "BlockStatement") {
                        context.report({node: body, message: "Wrap the for loop body in braces."});
                    }
                }

                return {ForStatement: checkBody, ForInStatement: checkBody, ForOfStatement: checkBody};
            },
        },
    },
};
