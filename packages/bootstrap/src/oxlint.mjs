export default {
    meta: {name: "typesec"},
    rules: {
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
