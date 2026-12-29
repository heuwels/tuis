import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

/**
 * `credentials` are the caller's Authorization and Cookie headers. Every tool
 * call sends them on, so a token's scopes apply to MCP tools too.
 */
// The fields that PUT /api/households/:id/appliances/:id clears when the body leaves them out.
const APPLIANCE_FIELDS = ["name", "location", "brand", "model", "purchaseDate", "warrantyExpiry", "manualUrl", "warrantyDocUrl", "notes"];

export function createMcpServer(
  baseUrl: string,
  credentials: Record<string, string> = {}
) {
  async function api(path: string, options?: RequestInit) {
    const res = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...credentials,
        ...options?.headers,
      },
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`API ${res.status}: ${body}`);
    }
    return res.json();
  }

  function text(data: unknown): { content: [{ type: "text"; text: string }] } {
    return {
      content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
    };
  }

  const server = new McpServer({
    name: "tuis",
    version: "1.0.0",
  });

  // ─── Tasks ───────────────────────────────────────────────────────────────────

  server.tool(
    "list_tasks",
    "List all household tasks/chores. Returns name, area, frequency, due dates, and assignment info.",
    { householdId: z.number().describe("Household ID") },
    async ({ householdId }) => text(await api(`/api/households/${householdId}/tasks`))
  );

  server.tool(
    "get_task",
    "Get a single task by ID with full details.",
    { householdId: z.number().describe("Household ID"), id: z.number().describe("Task ID") },
    async ({ householdId, id }) => text(await api(`/api/households/${householdId}/tasks/${id}`))
  );

  server.tool(
    "create_task",
    "Create a new household task/chore.",
    {
      householdId: z.number().describe("Household ID"),
      name: z.string().describe("Task name"),
      area: z.string().describe("Area of the house (e.g. Kitchen, Bathroom, Outdoor)"),
      frequency: z.string().describe("How often: Daily, Weekly, Bi-Weekly, Monthly, Quarterly, Bi-Annually, Annual, Ad-hoc"),
      assignedDay: z.string().optional().describe("Day of week if weekly"),
      season: z.string().optional().describe("Season relevance"),
      notes: z.string().optional().describe("Additional notes"),
      nextDue: z.string().optional().describe("Next due date (ISO format)"),
      assignedTo: z.number().optional().describe("User ID to assign to"),
      applianceId: z.number().optional().describe("Linked appliance ID"),
    },
    async ({ householdId, ...params }) => text(await api(`/api/households/${householdId}/tasks`, { method: "POST", body: JSON.stringify(params) }))
  );

  server.tool(
    "update_task",
    "Update an existing task.",
    {
      householdId: z.number().describe("Household ID"),
      id: z.number().describe("Task ID"),
      name: z.string().optional(),
      area: z.string().optional(),
      frequency: z.string().optional(),
      assignedDay: z.string().optional(),
      season: z.string().optional(),
      notes: z.string().optional(),
      nextDue: z.string().optional(),
      assignedTo: z.number().optional(),
      applianceId: z.number().optional(),
    },
    async ({ householdId, id, ...body }) => text(await api(`/api/households/${householdId}/tasks/${id}`, { method: "PUT", body: JSON.stringify(body) }))
  );

  server.tool(
    "complete_task",
    "Mark a task as completed. Automatically calculates the next due date based on frequency.",
    {
      householdId: z.number().describe("Household ID"),
      id: z.number().describe("Task ID"),
      completedDate: z.string().optional().describe("Completion date (ISO format, defaults to today)"),
      completedBy: z.string().optional().describe("User ID who completed it"),
      vendorId: z.number().optional().describe("Vendor who did the work"),
      cost: z.string().optional().describe("Cost if applicable"),
    },
    async ({ householdId, id, ...body }) =>
      text(await api(`/api/households/${householdId}/tasks/${id}/complete`, { method: "POST", body: JSON.stringify(body) }))
  );

  server.tool(
    "snooze_task",
    "Snooze a task to push back its due date.",
    {
      householdId: z.number().describe("Household ID"),
      id: z.number().describe("Task ID"),
      duration: z.enum(["1day", "3days", "1week", "2weeks"]).describe("How long to snooze"),
    },
    async ({ householdId, id, ...body }) =>
      text(await api(`/api/households/${householdId}/tasks/${id}/snooze`, { method: "POST", body: JSON.stringify(body) }))
  );

  server.tool(
    "delete_task",
    "Delete a task permanently.",
    { householdId: z.number().describe("Household ID"), id: z.number().describe("Task ID") },
    async ({ householdId, id }) => text(await api(`/api/households/${householdId}/tasks/${id}`, { method: "DELETE" }))
  );

  // ─── Shopping ────────────────────────────────────────────────────────────────

  server.tool(
    "get_shopping_lists",
    "Get all shopping lists with item counts.",
    {},
    async () => text(await api("/api/shopping/lists"))
  );

  server.tool(
    "get_shopping_list",
    "Get a shopping list with all its items.",
    { id: z.number().describe("List ID") },
    async ({ id }) => text(await api(`/api/shopping/lists/${id}`))
  );

  server.tool(
    "create_shopping_list",
    "Create a new shopping list.",
    {
      name: z.string().describe("List name"),
      color: z.string().optional().describe("Hex color"),
    },
    async (params) => text(await api("/api/shopping/lists", { method: "POST", body: JSON.stringify(params) }))
  );

  server.tool(
    "add_shopping_item",
    "Add an item to a shopping list.",
    {
      listId: z.number().describe("Shopping list ID"),
      name: z.string().describe("Item name"),
      quantity: z.string().optional().describe("Quantity (e.g. '2', '500g')"),
      addedBy: z.number().optional().describe("User ID who added it"),
    },
    async (params) => text(await api("/api/shopping/items", { method: "POST", body: JSON.stringify(params) }))
  );

  server.tool(
    "update_shopping_item",
    "Update a shopping item (e.g. check/uncheck it, change quantity).",
    {
      id: z.number().describe("Item ID"),
      name: z.string().optional(),
      quantity: z.string().optional(),
      checked: z.boolean().optional().describe("Whether the item is checked off"),
    },
    async ({ id, ...body }) =>
      text(await api(`/api/shopping/items/${id}`, { method: "PUT", body: JSON.stringify(body) }))
  );

  server.tool(
    "delete_shopping_item",
    "Delete a shopping item.",
    { id: z.number().describe("Item ID") },
    async ({ id }) => text(await api(`/api/shopping/items/${id}`, { method: "DELETE" }))
  );

  server.tool(
    "clear_checked_items",
    "Remove all checked items from a shopping list.",
    { listId: z.number().describe("Shopping list ID") },
    async (params) =>
      text(await api("/api/shopping/items/clear", { method: "POST", body: JSON.stringify(params) }))
  );

  server.tool(
    "shopping_suggestions",
    "Get autocomplete suggestions for shopping items based on history.",
    { q: z.string().describe("Search query (at least 1 character)") },
    async ({ q }) => text(await api(`/api/shopping/suggestions?q=${encodeURIComponent(q)}`))
  );

  // ─── Meals ───────────────────────────────────────────────────────────────────

  server.tool(
    "get_meal_plan",
    "Get the meal plan for a date range.",
    {
      start: z.string().describe("Start date (ISO format, e.g. 2026-04-07)"),
      end: z.string().describe("End date (ISO format, e.g. 2026-04-13)"),
    },
    async ({ start, end }) =>
      text(await api(`/api/meals?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`))
  );

  server.tool(
    "get_meal",
    "Get the meal for a specific date with full recipe details.",
    { date: z.string().describe("Date (ISO format, e.g. 2026-04-07)") },
    async ({ date }) => text(await api(`/api/meals/${date}`))
  );

  server.tool(
    "set_meal",
    "Set or update the meal for a specific date and slot.",
    {
      date: z.string().describe("Date (ISO format, e.g. 2026-04-07)"),
      slot: z.enum(["side", "main", "dessert"]).default("main").describe("Meal slot"),
      recipeId: z.number().optional().describe("Recipe ID (use this OR customMeal)"),
      customMeal: z.string().optional().describe("Custom meal name (use this OR recipeId)"),
      notes: z.string().optional(),
    },
    async ({ date, ...body }) =>
      text(await api(`/api/meals/${date}`, { method: "PUT", body: JSON.stringify(body) }))
  );

  server.tool(
    "delete_meal",
    "Remove a meal plan entry. Specify slot to delete one slot, or omit to clear the whole day.",
    {
      date: z.string().describe("Date (ISO format)"),
      slot: z.enum(["side", "main", "dessert"]).optional().describe("Meal slot to delete (omit to clear all)"),
    },
    async ({ date, slot }) =>
      text(await api(`/api/meals/${date}${slot ? `?slot=${slot}` : ""}`, { method: "DELETE" }))
  );

  server.tool(
    "get_meal_ingredients",
    "Get aggregated ingredients needed for meals in a date range. Also shows which items are already on a shopping list.",
    {
      start: z.string().describe("Start date (ISO format)"),
      end: z.string().describe("End date (ISO format)"),
    },
    async ({ start, end }) =>
      text(await api(`/api/meals/ingredients?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`))
  );

  // ─── Recipes ─────────────────────────────────────────────────────────────────

  server.tool(
    "list_recipes",
    "List all recipes, optionally search by name.",
    { q: z.string().optional().describe("Search query") },
    async ({ q }) => text(await api(`/api/recipes${q ? `?q=${encodeURIComponent(q)}` : ""}`))
  );

  server.tool(
    "get_recipe",
    "Get a recipe with its ingredients.",
    { id: z.number().describe("Recipe ID") },
    async ({ id }) => text(await api(`/api/recipes/${id}`))
  );

  server.tool(
    "create_recipe",
    "Create a new recipe.",
    {
      name: z.string().describe("Recipe name"),
      description: z.string().optional(),
      instructions: z.string().optional(),
      prepTime: z.number().optional().describe("Prep time in minutes"),
      cookTime: z.number().optional().describe("Cook time in minutes"),
      servings: z.number().optional(),
      imageUrl: z.string().optional(),
      ingredients: z
        .array(z.object({ name: z.string(), quantity: z.string().optional() }))
        .optional()
        .describe("List of ingredients"),
    },
    async (params) => text(await api("/api/recipes", { method: "POST", body: JSON.stringify(params) }))
  );

  server.tool(
    "update_recipe",
    "Update an existing recipe.",
    {
      id: z.number().describe("Recipe ID"),
      name: z.string().optional(),
      description: z.string().optional(),
      instructions: z.string().optional(),
      prepTime: z.number().optional(),
      cookTime: z.number().optional(),
      servings: z.number().optional(),
      imageUrl: z.string().optional(),
      ingredients: z
        .array(z.object({ name: z.string(), quantity: z.string().optional() }))
        .optional(),
    },
    async ({ id, ...body }) =>
      text(await api(`/api/recipes/${id}`, { method: "PUT", body: JSON.stringify(body) }))
  );

  server.tool(
    "delete_recipe",
    "Delete a recipe.",
    { id: z.number().describe("Recipe ID") },
    async ({ id }) => text(await api(`/api/recipes/${id}`, { method: "DELETE" }))
  );

  // ─── Activities (/api/together) ───────────────────────────────────────────────────

  server.tool(
    "list_activities",
    "List activities from the household's Activities list. Can filter by status, category, or search.",
    {
      status: z.string().optional().describe("Filter: wishlist, planned, completed"),
      category: z.string().optional().describe("Filter: location, activity, restaurant, dish, film"),
      q: z.string().optional().describe("Search query"),
    },
    async ({ status, category, q }) => {
      const params = new URLSearchParams();
      if (status) params.set("status", status);
      if (category) params.set("category", category);
      if (q) params.set("q", q);
      const qs = params.toString();
      return text(await api(`/api/together${qs ? `?${qs}` : ""}`));
    }
  );

  server.tool(
    "get_activity",
    "Get a single activity with full details.",
    { id: z.number().describe("Activity ID") },
    async ({ id }) => text(await api(`/api/together/${id}`))
  );

  server.tool(
    "create_activity",
    "Add a new activity to the household's Activities list. The category 'activity' shows as 'Outing' in the app.",
    {
      title: z.string().describe("Activity title"),
      category: z.enum(["location", "activity", "restaurant", "dish", "film"]).describe("Category"),
      notes: z.string().optional(),
      status: z.enum(["wishlist", "planned", "completed"]).optional(),
      url: z.string().optional(),
      location: z.string().optional(),
      estimatedCost: z.enum(["low", "medium", "high", "splurge"]).optional(),
      duration: z.enum(["quick", "half-day", "full-day", "weekend", "week+"]).optional(),
      season: z.enum(["any", "spring", "summer", "fall", "winter"]).optional(),
      priority: z.enum(["low", "medium", "high"]).optional(),
      tags: z.string().optional().describe("JSON array of tags as string"),
    },
    async (params) => text(await api("/api/together", { method: "POST", body: JSON.stringify(params) }))
  );

  server.tool(
    "update_activity",
    "Update an existing activity.",
    {
      id: z.number().describe("Activity ID"),
      title: z.string().optional(),
      category: z.string().optional(),
      notes: z.string().optional(),
      status: z.string().optional(),
      completedDate: z.string().optional(),
      rating: z.number().optional().describe("1-5 rating"),
      review: z.string().optional(),
      url: z.string().optional(),
      location: z.string().optional(),
      estimatedCost: z.string().optional(),
      duration: z.string().optional(),
      season: z.string().optional(),
      priority: z.string().optional(),
      tags: z.string().optional(),
    },
    async ({ id, ...body }) =>
      text(await api(`/api/together/${id}`, { method: "PUT", body: JSON.stringify(body) }))
  );

  server.tool(
    "delete_activity",
    "Delete an activity.",
    { id: z.number().describe("Activity ID") },
    async ({ id }) => text(await api(`/api/together/${id}`, { method: "DELETE" }))
  );

  // ─── Stats ───────────────────────────────────────────────────────────────────

  server.tool(
    "get_stats",
    "Get household chore statistics: total tasks, overdue count, completions by day/area/task, and trends.",
    { householdId: z.number().describe("Household ID") },
    async ({ householdId }) => text(await api(`/api/households/${householdId}/stats`))
  );

  // ─── Users ───────────────────────────────────────────────────────────────────

  server.tool(
    "list_users",
    "List all household members.",
    {},
    async () => text(await api("/api/users"))
  );

  server.tool(
    "create_user",
    "Create a new household member.",
    {
      name: z.string().describe("Person's name"),
      color: z.string().optional().describe("Hex color for UI display"),
    },
    async (params) => text(await api("/api/users", { method: "POST", body: JSON.stringify(params) }))
  );

  // ─── Appliances ──────────────────────────────────────────────────────────────

  server.tool(
    "list_appliances",
    "List all household appliances.",
    {
      householdId: z.number().describe("Household ID"),
      search: z.string().optional().describe("Search by name"),
      location: z.string().optional().describe("Filter by location"),
    },
    async ({ householdId, search, location }) => {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (location) params.set("location", location);
      const qs = params.toString();
      return text(await api(`/api/households/${householdId}/appliances${qs ? `?${qs}` : ""}`));
    }
  );

  server.tool(
    "get_appliance",
    "Get appliance details with linked tasks and service history.",
    { householdId: z.number().describe("Household ID"), id: z.number().describe("Appliance ID") },
    async ({ householdId, id }) => text(await api(`/api/households/${householdId}/appliances/${id}`))
  );

  server.tool(
    "create_appliance",
    "Add a new household appliance.",
    {
      householdId: z.number().describe("Household ID"),
      name: z.string().describe("Appliance name (e.g. Dishwasher, Oven, Hot Water System)"),
      location: z.string().optional().describe("Where it is (e.g. Kitchen, Laundry, Garage)"),
      brand: z.string().optional().describe("Manufacturer"),
      model: z.string().optional().describe("Model number"),
      purchaseDate: z.string().optional().describe("Purchase date (ISO format)"),
      warrantyExpiry: z.string().optional().describe("Warranty expiry date (ISO format)"),
      manualUrl: z.string().optional().describe("URL to product manual"),
      warrantyDocUrl: z.string().optional().describe("URL to warranty document"),
      notes: z.string().optional(),
      siteId: z.number().nullable().optional().describe("The site plan that the appliance is on (list_sites). Send it with featureKey"),
      featureKey: z.string().nullable().optional().describe("The key of the room or the building on the site plan. Send null for both to clear the place"),
    },
    async ({ householdId, ...params }) => text(await api(`/api/households/${householdId}/appliances`, { method: "POST", body: JSON.stringify(params) }))
  );

  server.tool(
    "update_appliance",
    "Update an existing appliance.",
    {
      householdId: z.number().describe("Household ID"),
      id: z.number().describe("Appliance ID"),
      name: z.string().optional(),
      location: z.string().optional(),
      brand: z.string().optional(),
      model: z.string().optional(),
      purchaseDate: z.string().optional(),
      warrantyExpiry: z.string().optional(),
      manualUrl: z.string().optional(),
      warrantyDocUrl: z.string().optional(),
      notes: z.string().optional(),
      siteId: z.number().nullable().optional().describe("The site plan that the appliance is on (list_sites). Send it with featureKey"),
      featureKey: z.string().nullable().optional().describe("The key of the room or the building on the site plan. Send null for both to clear the place"),
    },
    async ({ householdId, id, ...changes }) => {
      // The route replaces the whole record, so send the current values too.
      const path = `/api/households/${householdId}/appliances/${id}`;
      const current = (await api(path)) as Record<string, unknown>;
      const keep = Object.fromEntries(APPLIANCE_FIELDS.map((k) => [k, current?.[k] ?? null]));
      return text(await api(path, { method: "PUT", body: JSON.stringify({ ...keep, ...changes }) }));
    }
  );

  server.tool(
    "delete_appliance",
    "Delete an appliance.",
    { householdId: z.number().describe("Household ID"), id: z.number().describe("Appliance ID") },
    async ({ householdId, id }) => text(await api(`/api/households/${householdId}/appliances/${id}`, { method: "DELETE" }))
  );

  // ─── Vendors ─────────────────────────────────────────────────────────────────

  server.tool(
    "list_vendors",
    "List all service vendors/contractors.",
    {
      householdId: z.number().describe("Household ID"),
      search: z.string().optional().describe("Search by name"),
      category: z.string().optional().describe("Filter by category (Plumber, Electrician, etc.)"),
    },
    async ({ householdId, search, category }) => {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (category) params.set("category", category);
      const qs = params.toString();
      return text(await api(`/api/households/${householdId}/vendors${qs ? `?${qs}` : ""}`));
    }
  );

  server.tool(
    "get_vendor",
    "Get vendor details with job history.",
    { householdId: z.number().describe("Household ID"), id: z.number().describe("Vendor ID") },
    async ({ householdId, id }) => text(await api(`/api/households/${householdId}/vendors/${id}`))
  );

  server.tool(
    "create_vendor",
    "Add a new service vendor/contractor.",
    {
      householdId: z.number().describe("Household ID"),
      name: z.string().describe("Vendor/business name"),
      category: z.string().optional().describe("Category: Plumber, Electrician, HVAC, Appliance Repair, Landscaping, Cleaning, Chimney, General, Other"),
      phone: z.string().optional(),
      email: z.string().optional(),
      website: z.string().optional(),
      notes: z.string().optional(),
      rating: z.number().optional().describe("Rating 1-5"),
    },
    async ({ householdId, ...params }) => text(await api(`/api/households/${householdId}/vendors`, { method: "POST", body: JSON.stringify(params) }))
  );

  server.tool(
    "update_vendor",
    "Update an existing vendor.",
    {
      householdId: z.number().describe("Household ID"),
      id: z.number().describe("Vendor ID"),
      name: z.string().optional(),
      category: z.string().optional(),
      phone: z.string().optional(),
      email: z.string().optional(),
      website: z.string().optional(),
      notes: z.string().optional(),
      rating: z.number().optional(),
    },
    async ({ householdId, id, ...body }) =>
      text(await api(`/api/households/${householdId}/vendors/${id}`, { method: "PUT", body: JSON.stringify(body) }))
  );

  server.tool(
    "delete_vendor",
    "Delete a vendor.",
    { householdId: z.number().describe("Household ID"), id: z.number().describe("Vendor ID") },
    async ({ householdId, id }) => text(await api(`/api/households/${householdId}/vendors/${id}`, { method: "DELETE" }))
  );

  // ─── Projects ────────────────────────────────────────────────────────────────

  const siteFeature = z.object({
    key: z.string().describe("Short and stable, e.g. 'shed', 'back-fence'"),
    kind: z.enum(["boundary", "building", "room", "surface", "zone", "wall", "fence", "service", "dimension", "door", "window", "gate", "tree", "fixture", "label"]),
    name: z.string().optional(),
    geometry: z
      .object({
        points: z.array(z.tuple([z.number(), z.number()])).optional().describe("Areas and lines: [x, y] in mm"),
        at: z.tuple([z.number(), z.number()]).optional().describe("Points: [x, y] in mm"),
        radius: z.number().optional().describe("Points: mm"),
        host: z.string().optional().describe("Openings: the key of the wall, fence or area"),
        offset: z.number().optional().describe("Openings: mm along the host"),
        width: z.number().optional().describe("Openings: mm"),
      })
      .describe("Units are millimetres. y goes down."),
    parent: z.string().optional().describe("e.g. a room's building"),
    accuracy: z.enum(["measured", "traced", "guessed"]).optional(),
    props: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional().describe("e.g. { material: 'paving' } or { service: 'water' }"),
    notes: z.string().optional(),
  });

  const material = z.object({
    key: z.string().optional().describe("Stable ID, e.g. 'pavers'. Keep it the same in later pushes, so the household's ticks and edits stay on the item."),
    section: z.string().optional().describe("Group, e.g. 'Base', 'Paving', 'Edging'"),
    name: z.string(),
    quantity: z.number().optional(),
    unit: z.string().optional().describe("e.g. 'm²', 'bag', 'each', 'tonne'"),
    unitPrice: z.number().optional().describe("Price for one unit, in dollars"),
    supplier: z.string().optional(),
    url: z.string().optional(),
    priceDate: z.string().optional().describe("Date the price was checked, YYYY-MM-DD"),
    vendorId: z.number().optional().describe("A vendor of the household"),
    notes: z.string().optional(),
  });
  const equipment = material.omit({ vendorId: true }).extend({
    source: z.enum(["owned", "buy", "hire", "borrow"]).optional().describe("Owned and borrowed cost nothing"),
  });
  const step = z.object({
    key: z.string().optional(),
    phase: z.string().optional().describe("Group of steps, e.g. 'Day 1: prepare the site'"),
    title: z.string(),
    body: z.string().optional().describe("Markdown: paragraphs, '- ' lists, **bold**"),
    diagram: z.string().optional().describe("Key of a diagram to show with the step"),
    duration: z.string().optional().describe("e.g. '2 h', 'half a day'"),
  });
  const question = z.object({
    key: z.string().optional(),
    text: z.string(),
    answer: z.string().optional(),
    resolved: z.boolean().optional(),
  });
  const diagram = z.object({
    key: z.string(),
    title: z.string(),
    caption: z.string().optional(),
    svg: z.string().optional().describe("Plain SVG with a viewBox. No scripts, no external links or images, no foreignObject."),
    chart: z
      .object({
        type: z.enum(["bar", "pie", "timeline"]),
        unit: z.string().optional(),
        data: z.array(z.object({ label: z.string(), value: z.number() })).optional().describe("bar and pie"),
        items: z.array(z.object({ label: z.string(), start: z.string(), end: z.string() })).optional().describe("timeline, dates as YYYY-MM-DD"),
      })
      .optional(),
  });

  server.tool(
    "list_projects",
    "List the household's projects with status, budget, cost totals, and dependsOn (the IDs of the projects that must be done first).",
    { householdId: z.number().describe("Household ID") },
    async ({ householdId }) => text(await api(`/api/households/${householdId}/projects`))
  );

  server.tool(
    "get_project_timeline",
    "Put all open projects on one timeline: the start and end of each, what it waits for, the last finish date, the cost, and the money still to spend by month. 'critical' projects set the finish date. Use it to answer 'when can we start X?' and 'what does it all cost?'.",
    { householdId: z.number().describe("Household ID") },
    async ({ householdId }) => text(await api(`/api/households/${householdId}/projects/timeline`))
  );

  server.tool(
    "get_project",
    "Get a project with its materials, equipment, steps, open questions, diagrams, totals and version list. Items have 'edited' (fields the household changed), 'done', 'dropped' and 'origin' ('user' items were added in the app).",
    { householdId: z.number().describe("Household ID"), id: z.number().describe("Project ID") },
    async ({ householdId, id }) => text(await api(`/api/households/${householdId}/projects/${id}`))
  );

  server.tool(
    "push_project",
    "Create a project plan (no id) or push a new version of one (with id). A list you leave out stays as it is; an empty list clears it. Items match the last push by key. Fields the household edited in the app are kept, and the result lists them in 'kept'. Items you leave out are deleted, unless the household ticked or edited them: then they stay as 'dropped'. Diagrams are replaced as a whole when you send them.",
    {
      householdId: z.number().describe("Household ID"),
      id: z.number().optional().describe("Project ID, to push a new version"),
      title: z.string().optional().describe("Required when creating"),
      summary: z.string().optional().describe("Markdown overview: the goal, the scope, the main decisions"),
      status: z.enum(["planning", "ready", "in_progress", "on_hold", "done", "cancelled"]).optional(),
      budget: z.number().optional().describe("Budget in dollars"),
      targetDate: z.string().optional().describe("Finish by, YYYY-MM-DD"),
      startDate: z.string().nullable().optional().describe("Do not start before this date, YYYY-MM-DD"),
      durationDays: z.number().nullable().optional().describe("Calendar days from start to end, with waiting time such as concrete that cures. Without it, Tuis adds up the step durations at 8 hours a day."),
      dependsOn: z.array(z.number()).optional().describe("IDs of the projects that must be done before this one starts, e.g. move the shed before the plinth boards behind it. Replaces the whole list."),
      note: z.string().optional().describe("What changed in this push"),
      materials: z.array(material).optional(),
      equipment: z.array(equipment).optional(),
      steps: z.array(step).optional(),
      questions: z.array(question).optional().describe("What is still open, e.g. a permit to check with the council"),
      diagrams: z.array(diagram).optional(),
      site: z
        .object({
          siteId: z.number().describe("The site plan that the project changes"),
          add: z.array(siteFeature).optional().describe("New features, or new versions of features (same key), e.g. the patio and the shed in its new place"),
          remove: z.array(z.string()).optional().describe("Keys of features that the project takes away"),
        })
        .nullable()
        .optional()
        .describe("The changes to the site plan, drawn over the site in the app. The site changes only when the household marks them done (apply_project_site). null takes them away."),
    },
    async ({ householdId, id, ...plan }) =>
      text(
        await api(`/api/households/${householdId}/projects${id ? `/${id}` : ""}`, {
          method: id ? "PUT" : "POST",
          body: JSON.stringify(plan),
        })
      )
  );

  server.tool(
    "get_project_version",
    "Get one earlier push of a project plan, as it was sent.",
    { householdId: z.number().describe("Household ID"), id: z.number().describe("Project ID"), version: z.number() },
    async ({ householdId, id, version }) => text(await api(`/api/households/${householdId}/projects/${id}/versions/${version}`))
  );

  // ─── Site plan ───────────────────────────────────────────────────────────────

  async function image(path: string) {
    const res = await fetch(`${baseUrl}${path}`, { headers: { ...credentials } });
    if (!res.ok) throw new Error(`API ${res.status}: ${await res.text()}`);
    const data = Buffer.from(await res.arrayBuffer()).toString("base64");
    return { content: [{ type: "image" as const, data, mimeType: "image/png" }] };
  }

  const json = (body: unknown, method = "POST") => ({ method, body: JSON.stringify(body) });

  server.tool(
    "list_sites",
    "List the site plans of a household: the land and the house as shapes in millimetres.",
    { householdId: z.number().describe("Household ID") },
    async ({ householdId }) => text(await api(`/api/households/${householdId}/sites`))
  );

  server.tool(
    "get_site",
    "Get a site plan with every feature, its shape and its sizes (area in m², lengths of the sides in mm). Read this before you draw or plan. A feature with accuracy 'traced' or 'guessed' can be wrong: say so when a cost depends on it.",
    { householdId: z.number().describe("Household ID"), siteId: z.number() },
    async ({ householdId, siteId }) => text(await api(`/api/households/${householdId}/sites/${siteId}`))
  );

  server.tool(
    "create_site",
    "Create an empty site plan. Then add features with site_put.",
    {
      householdId: z.number().describe("Household ID"),
      name: z.string().describe("e.g. '12 Smith St'"),
      northDeg: z.number().optional().describe("Where north is on the drawing, in degrees clockwise from up"),
    },
    async ({ householdId, ...body }) => text(await api(`/api/households/${householdId}/sites`, json(body)))
  );

  server.tool(
    "site_put",
    `Add features to a site plan, or replace them by key. Units are millimetres. The origin [0, 0] is a corner of the block, x goes right and y goes DOWN, as on a screen.
Kinds and their geometry:
- Areas, { points: [[x,y], ...] } (3 or more corners): boundary (the block), building, room, surface (lawn, paving, deck: props.material), zone (e.g. a setback).
- Lines, { points } (2 or more): wall (props.thickness in mm), fence, service (props.service: water, sewer, stormwater, gas, power, data), dimension.
- Openings, { host, offset, width }: door, window, gate. host is the key of a wall, a fence or an area; offset is the distance in mm along it from its first point.
- Points, { at: [x,y], radius? }: tree (radius = canopy), fixture (tap, meter, pit, light), label.
Set accuracy: 'measured' (from a tape or a plan), 'traced' (from a photo) or 'guessed'. The server keeps a copy of the site before each change (site_history).`,
    {
      householdId: z.number().describe("Household ID"),
      siteId: z.number(),
      features: z.array(siteFeature).optional(),
      remove: z.array(z.string()).optional().describe("Keys to delete. Their children and openings go too."),
      name: z.string().optional(),
      northDeg: z.number().optional(),
      reason: z.string().optional().describe("What this change is, for the history"),
    },
    async ({ householdId, siteId, ...body }) => text(await api(`/api/households/${householdId}/sites/${siteId}`, json(body, "PATCH")))
  );

  server.tool(
    "site_render",
    "Look at the site plan as an image. Use it after each change to check your drawing, and with backdrop to compare it with the photo. project draws the changes of a project in green, and the features it removes in orange.",
    {
      householdId: z.number().describe("Household ID"),
      siteId: z.number(),
      backdrop: z.boolean().optional().describe("Draw the photo under the drawing"),
      project: z.number().optional().describe("A project ID: draw its changes"),
      focus: z.string().optional().describe("A feature key to zoom to, e.g. 'house'. Small rooms show their labels only when you zoom in."),
      outline: z.boolean().optional().describe("Outlines with no fill, labelled with keys. With backdrop, use it to check the trace against the photo."),
      labels: z.boolean().optional(),
      sizes: z.boolean().optional(),
      width: z.number().optional().describe("Pixels, 200 to 3000. Default 1200."),
    },
    async ({ householdId, siteId, backdrop, project, focus, outline, labels, sizes, width }) => {
      const q = new URLSearchParams({ format: "png" });
      if (backdrop) q.set("backdrop", "1");
      if (focus) q.set("focus", focus);
      if (outline) q.set("outline", "1");
      if (project) q.set("project", String(project));
      if (labels === false) q.set("labels", "0");
      if (sizes === false) q.set("sizes", "0");
      if (width) q.set("width", String(width));
      return image(`/api/households/${householdId}/sites/${siteId}/render?${q}`);
    }
  );

  server.tool(
    "site_measure",
    "Measure on the site plan: the distance between two features or points ({ from, to }, 0 when they touch), or the sizes of one feature and its gap to the boundary ({ feature }). Use it for every size in a plan, not your own sums.",
    {
      householdId: z.number().describe("Household ID"),
      siteId: z.number(),
      from: z.union([z.string(), z.tuple([z.number(), z.number()])]).optional().describe("A feature key or [x, y] in mm"),
      to: z.union([z.string(), z.tuple([z.number(), z.number()])]).optional(),
      feature: z.string().optional(),
    },
    async ({ householdId, siteId, ...body }) => text(await api(`/api/households/${householdId}/sites/${siteId}/measure`, json(body)))
  );

  server.tool(
    "site_calibrate",
    "Scale the drawing so that one real length is right, e.g. 'the back fence is 15.2 m'. Every feature that is not 'measured' scales about the origin, and the photo too. The reference becomes 'measured'. Ask the household for one long length that they measured.",
    {
      householdId: z.number().describe("Household ID"),
      siteId: z.number(),
      feature: z.string().describe("The key of a line, an area or an opening"),
      lengthMm: z.number().describe("The real length in millimetres"),
      side: z.number().optional().describe("For an area: the side, from 0 (first point to second point)"),
    },
    async ({ householdId, siteId, ...body }) => text(await api(`/api/households/${householdId}/sites/${siteId}/calibrate`, json(body)))
  );

  server.tool(
    "site_backdrop",
    "Place the photo under the drawing: its top-left corner (x, y in mm), its scale (mmPerPx), its rotation and its opacity. The household adds the photo in the app (Site plan, then Photo). Send imageBase64 only if you have the file as base64.",
    {
      householdId: z.number().describe("Household ID"),
      siteId: z.number(),
      x: z.number().optional(),
      y: z.number().optional(),
      mmPerPx: z.number().optional().describe("Millimetres for each pixel of the photo"),
      rotation: z.number().optional().describe("Degrees clockwise"),
      opacity: z.number().optional().describe("0 to 1"),
      imageBase64: z.string().optional().describe("A PNG or a JPEG, 10 MB at most"),
    },
    async ({ householdId, siteId, ...body }) => text(await api(`/api/households/${householdId}/sites/${siteId}/backdrop`, json(body, "PUT")))
  );

  server.tool(
    "site_history",
    "List the copies of a site plan before each change, newest first. site_restore puts one back.",
    { householdId: z.number().describe("Household ID"), siteId: z.number() },
    async ({ householdId, siteId }) => text(await api(`/api/households/${householdId}/sites/${siteId}/history`))
  );

  server.tool(
    "site_restore",
    "Undo: put the site plan back as it was in one copy from site_history. The current plan is kept in the history first.",
    { householdId: z.number().describe("Household ID"), siteId: z.number(), historyId: z.number() },
    async ({ householdId, siteId, historyId }) => text(await api(`/api/households/${householdId}/sites/${siteId}/history/${historyId}`, { method: "POST" }))
  );

  server.tool(
    "apply_project_site",
    "Put the changes of a project into its site plan, when the work is done. Ask the household first.",
    { householdId: z.number().describe("Household ID"), id: z.number().describe("Project ID") },
    async ({ householdId, id }) => text(await api(`/api/households/${householdId}/projects/${id}/site`, { method: "POST" }))
  );

  server.tool(
    "project_to_chores",
    "Make chores from the steps of a project, each due once. A step that has a chore already is skipped.",
    {
      householdId: z.number().describe("Household ID"),
      id: z.number().describe("Project ID"),
      itemIds: z.array(z.number()).optional().describe("The steps. Default: every step that is not done."),
      startDate: z.string().optional().describe("YYYY-MM-DD. Default: today."),
      spread: z.boolean().optional().describe("Give each chore the next day"),
      assignedTo: z.number().optional().describe("User ID"),
    },
    async ({ householdId, id, ...body }) => text(await api(`/api/households/${householdId}/projects/${id}/chores`, json(body)))
  );

  // ─── Inventory ───────────────────────────────────────────────────────────────

  const place = {
    siteId: z.number().nullable().optional().describe("The site plan the thing is on"),
    featureKey: z.string().nullable().optional().describe("The feature it is in, e.g. 'garage'"),
    spot: z.string().optional().describe("Where in the feature, e.g. 'shelf 2, left'"),
  };

  server.tool(
    "list_inventory",
    "List the things in the house and where they are. q searches the name, the category, the spot, the notes and the place. Use it to answer 'where is the drill?' and to mark project equipment as owned.",
    { householdId: z.number().describe("Household ID"), q: z.string().optional() },
    async ({ householdId, q }) => text(await api(`/api/households/${householdId}/inventory${q ? `?q=${encodeURIComponent(q)}` : ""}`))
  );

  server.tool(
    "add_inventory",
    "Add a thing to the inventory.",
    {
      householdId: z.number().describe("Household ID"),
      name: z.string(),
      category: z.string().optional().describe("e.g. Tools, Garden, Camping"),
      quantity: z.number().optional(),
      unit: z.string().optional(),
      notes: z.string().optional(),
      ...place,
    },
    async ({ householdId, ...body }) => text(await api(`/api/households/${householdId}/inventory`, json(body)))
  );

  server.tool(
    "update_inventory",
    "Change a thing in the inventory. Only the fields you send change.",
    {
      householdId: z.number().describe("Household ID"),
      itemId: z.number(),
      name: z.string().optional(),
      category: z.string().nullable().optional(),
      quantity: z.number().nullable().optional(),
      unit: z.string().nullable().optional(),
      notes: z.string().nullable().optional(),
      ...place,
    },
    async ({ householdId, itemId, ...body }) => text(await api(`/api/households/${householdId}/inventory/${itemId}`, json(body, "PATCH")))
  );

  server.tool(
    "delete_inventory",
    "Delete a thing from the inventory.",
    { householdId: z.number().describe("Household ID"), itemId: z.number() },
    async ({ householdId, itemId }) => text(await api(`/api/households/${householdId}/inventory/${itemId}`, { method: "DELETE" }))
  );

  // ─── Recurring costs ─────────────────────────────────────────────────────────

  const costFields = {
    name: z.string().describe("e.g. Home insurance, Spotify, Driver licence"),
    kind: z.enum(["insurance", "bill", "subscription", "membership"]).describe("bill is for rego, council rates, power and water"),
    provider: z.string().nullable().optional().describe("The insurer or the company"),
    everyCount: z.number().optional().describe("The number of units in one period. Quarterly is 3 with everyUnit month (default: 1)"),
    everyUnit: z.enum(["week", "month", "year"]),
    nextDue: z.string().describe("The next payment or renewal (YYYY-MM-DD)"),
    autoRenews: z.boolean().optional().describe("It charges again by itself. False for a licence that lapses (default: true)"),
    isEstimate: z.boolean().optional().describe("The price is different each time, e.g. power. The yearly cost uses the average (default: false)"),
    remindDays: z.number().nullable().optional().describe("Remind this many days before the due date, 0 to 90, or null for no reminder. Use 30 for insurance"),
    userId: z.number().nullable().optional().describe("The person it is for"),
    vehicleId: z.number().nullable().optional().describe("The vehicle it is for. Insurance for a vehicle sets the insurance date of the vehicle"),
    propertyId: z.number().nullable().optional().describe("The property it is for"),
    isRego: z.boolean().optional().describe("The registration of the vehicle. It sets the rego date of the vehicle"),
    url: z.string().nullable().optional(),
    notes: z.string().nullable().optional(),
  };

  server.tool(
    "list_recurring_costs",
    "List insurance, bills, subscriptions and memberships, by due date. Each has its price history, the price change, the yearly and the monthly cost, and needsPrice when it renewed and nobody recorded the new price.",
    { householdId: z.number().describe("Household ID") },
    async ({ householdId }) => text(await api(`/api/households/${householdId}/finance/recurring`))
  );

  server.tool(
    "create_recurring_cost",
    "Add a recurring cost. List the costs first, so you do not add one twice. Use household expenses for a cost that comes once.",
    {
      householdId: z.number().describe("Household ID"),
      ...costFields,
      amount: z.number().describe("The current price for one period, in dollars"),
      since: z.string().optional().describe("The date of that price (YYYY-MM-DD). The default is one period before nextDue"),
    },
    async ({ householdId, ...body }) => text(await api(`/api/households/${householdId}/finance/recurring`, json(body)))
  );

  server.tool(
    "update_recurring_cost",
    "Change a recurring cost. Only the fields you send change. Use add_recurring_price for a new price. Set endedOn when the household cancels it, which keeps its history.",
    {
      householdId: z.number().describe("Household ID"),
      costId: z.number(),
      ...costFields,
      name: costFields.name.optional(),
      kind: costFields.kind.optional(),
      everyUnit: costFields.everyUnit.optional(),
      nextDue: costFields.nextDue.optional(),
      endedOn: z.string().nullable().optional().describe("The date it stopped (YYYY-MM-DD), or null to start it again"),
    },
    async ({ householdId, costId, ...body }) => text(await api(`/api/households/${householdId}/finance/recurring/${costId}`, json(body, "PUT")))
  );

  server.tool(
    "add_recurring_price",
    "Add a price to a recurring cost: a renewal, a bill, a price rise or an old price. Send renew: true only for the current renewal or bill, because it moves the next due date. To fill in the past, leave renew out.",
    {
      householdId: z.number().describe("Household ID"),
      costId: z.number(),
      date: z.string().describe("YYYY-MM-DD"),
      amount: z.number().describe("The price for one period, in dollars"),
      provider: z.string().nullable().optional().describe("The provider at that time (default: the current one)"),
      outcome: z.enum(["stayed", "haggled", "switched"]).nullable().optional().describe("What the household did at this renewal"),
      notes: z.string().nullable().optional(),
      renew: z.boolean().optional(),
    },
    async ({ householdId, costId, ...body }) => text(await api(`/api/households/${householdId}/finance/recurring/${costId}/prices`, json(body)))
  );

  server.tool(
    "delete_recurring_price",
    "Delete a wrong price from a recurring cost.",
    { householdId: z.number().describe("Household ID"), costId: z.number(), priceId: z.number() },
    async ({ householdId, costId, priceId }) => text(await api(`/api/households/${householdId}/finance/recurring/${costId}/prices/${priceId}`, { method: "DELETE" }))
  );

  server.tool(
    "delete_recurring_cost",
    "Delete a recurring cost and its price history. For a cost that the household cancelled, use update_recurring_cost with endedOn.",
    { householdId: z.number().describe("Household ID"), costId: z.number() },
    async ({ householdId, costId }) => text(await api(`/api/households/${householdId}/finance/recurring/${costId}`, { method: "DELETE" }))
  );

  server.registerPrompt(
    "draw-site",
    {
      title: "Draw the site plan from a photo",
      description: "Trace the block and the house from an aerial photo or a plan, then scale it to one real length.",
      argsSchema: { householdId: z.string().optional().describe("Household ID, if you know it") },
    },
    ({ householdId }) => ({
      messages: [{ role: "user", content: { type: "text", text: drawSitePrompt(householdId) } }],
    })
  );

  server.registerPrompt(
    "plan-project",
    {
      title: "Plan a house project",
      description: "Interview the household about a project, then push a full plan to Tuis.",
      argsSchema: {
        idea: z.string().describe("The project, e.g. 'Move the garden shed and lay a patio in the backyard'"),
        householdId: z.string().optional().describe("Household ID, if you know it"),
      },
    },
    ({ idea, householdId }) => ({
      messages: [{ role: "user", content: { type: "text", text: planProjectPrompt(idea, householdId) } }],
    })
  );

  return server;
}

export function planProjectPrompt(idea: string, householdId?: string): string {
  return `I want to plan this house project with you: ${idea}

Interview me, then push the plan to Tuis with push_project.

Before you ask anything:
- ${householdId ? `Use household ${householdId}.` : "Find my household (list_users, or ask me)."}
- Read what Tuis already knows: list_projects (a similar project can exist), list_appliances, list_vendors, list_inventory (the tools I own).
- Read the site plan: list_sites, then get_site and site_render. Take sizes from site_measure, not from me, when the features are there. Ask me only for what the plan does not have.

The interview:
- Ask one question at a time. Wait for my answer before the next question.
- Do not ask what Tuis already knows. Do not ask what you can work out.
- Cover the site (sizes, slope, ground, drainage, sun, access), the services below the ground, the rules, the materials and the finish, the budget, the dates, and which work I do and which work a tradie does.
- Give me a recommendation with each question, and say why.
- Flag each permit, setback and boundary rule as a question for me to check with the council. Do not state a local rule as a fact.
- When the work digs, include a Before You Dig Australia enquiry in the plan.

The plan:
- Materials with a quantity, a unit, a unit price, the supplier and priceDate. Prices are estimates: say so in the summary. Group them with section.
- Equipment with source: owned, buy, hire or borrow. It is owned when list_inventory has it.
- Steps in order, grouped with phase. Each step body explains how, in plain words.
- Diagrams where a picture helps: an SVG plan or cross-section with sizes in millimetres, a bar or pie chart of the costs, a timeline of the work. Link a diagram to its step with diagram.
- dependsOn, when another project must be done first. Ask me when the order is not clear. Push that project first if it is not in Tuis. Set durationDays when the work has waiting time or only happens on weekends.
- Questions for everything that is still open.
- Give each item a short key, and keep the keys the same when you push again.
- If the project changes the site (a new patio, a shed in a new place), send site: { siteId, add, remove }. Use new keys for new things, and the same key to move a thing. Check it with site_render and project.

Push the plan when no important question is open. Push the open questions with it. Then tell me the total cost, the open questions and what to do first.`;
}

export function drawSitePrompt(householdId?: string): string {
  return `Draw the site plan of my house in Tuis.

Before you start:
- ${householdId ? `Use household ${householdId}.` : "Find my household (list_users, or ask me)."}
- list_sites. If I have a site, get_site and site_render it, and change that one. If not, create_site.
- Ask me for a photo from above: a satellite screenshot of the block, or the plan from the sale. A photo from the yard is not good enough. I add it in the app (Site plan, then Photo), or you send it with site_backdrop.

The drawing:
- Units are millimetres. The origin is a corner of the block. y goes down.
- Start with the boundary, then the house, the other buildings, the surfaces, the fences, the trees and the fixtures. Give each feature a short key.
- Mark what you trace from the photo as accuracy 'traced'.
- After each change, site_render with backdrop and outline, and compare the outlines with the photo. Correct the shapes until they match. Use focus to zoom to a building and check its rooms.
- If I give you a floor plan with room sizes, take the sizes from it. Place the house from the site plan.
- Ask me for one long length that I measured, for example the back fence. Then site_calibrate with it.
- Ask me about what the photo cannot show: the services under the ground (water, sewer, stormwater, gas, power), the taps, the meters and the slope.

At the end, tell me what is measured, what is traced and what is guessed.`;
}
