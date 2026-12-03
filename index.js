console.log("index.js");
import { api } from "./core/api-client.js";
import { store } from "./core/store/store.js";
import { startRouter, isAdmin } from "./core/router.js";

async function initializeApp() {
    try {
        // Admin sees only User Management, which needs none of the ATM data loaded below
        if (isAdmin()) {
            store.setState({ regionsData: [], segments: [], appReady: true });
            startRouter();
            return;
        }

        // Fetch initial data
        const responseLocations = await api.get("/dashboard/cities-with-districts");
        const responseSegments = await api.get("/atm/segments");

        console.log("[init] responseLocations:", responseLocations);
        console.log("[init] responseLocations isArray:", Array.isArray(responseLocations));
        console.log("[init] responseLocations.data isArray:", Array.isArray(responseLocations?.data));
        console.log("[init] responseLocations keys:", Object.keys(responseLocations || {}));

        store.setState({
            regionsData: responseLocations,
            segments: responseSegments.data,
            appReady: true,
        });

        console.log("✅ Initial app data loaded into store.");
        console.log("✅ updateed at Jun 23, 2026");

        startRouter();
    } catch (error) {
        console.error("❌ Failed to load initial application data:", error);
        // You could dispatch to the store that an error occurred,
        // and show a global error message to the user.
    }
}

// Run the initialization function when the script loads
initializeApp();
