import { bootTrionic } from "trionic/runtime";
import * as mod_0 from "../../app/blog/[slug]/page.tsx";
import * as mod_1 from "../../app/layout.tsx";
import * as mod_2 from "../../app/about/page.tsx";
import * as mod_3 from "../../app/page.tsx";

const routes = [
{
  id: "page_2",
  routePath: "/blog/:slug",
  regexSource: "^/blog/([^/]+)/?$",
  paramNames: ["slug"],
  page: mod_0,
  layouts: [mod_1],
},
{
  id: "page_1",
  routePath: "/about",
  regexSource: "^/about/?$",
  paramNames: [],
  page: mod_2,
  layouts: [mod_1],
},
{
  id: "page_0",
  routePath: "/",
  regexSource: "^/$",
  paramNames: [],
  page: mod_3,
  layouts: [mod_1],
}
];

bootTrionic({
  routes,
  initialData: (window as { __TRIONIC_DATA?: unknown }).__TRIONIC_DATA,
});
