## Quick start

The example shows two ways to select orders for each customer.

- To keep all orders for each customer, use `array.group`.
- To keep only the last order for each customer, use `array.map`.

```ts
import {array} from "@typesec/the";

const orders = [
    {customer: "Ada", id: 1},
    {customer: "Lin", id: 2},
    {customer: "Ada", id: 3},
];

const byCustomer = array.group(orders, (order) => order.customer);
const latest = array.map(orders, (order) => order.customer);

console.log(byCustomer.get("Ada")?.length); // 2
console.log(latest.get("Ada")?.id); // 3
console.log(array.uniq(orders, (order) => order.customer).join(", ")); // Ada, Lin
```
