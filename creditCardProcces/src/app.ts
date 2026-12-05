import express from "express";
import cors from "cors"
import { pageController } from "./controllers/page-controller";
import { logger } from "./middleware/log-middleware";
import path from "path";
import { paymentController } from "./controllers/payment-controller";
import { errorMiddleware } from "./middleware/error-middleware";
import { Server } from "http";

export const DEFAULT_PORT = 3040;

// views/ and pages/ sit next to src/ (dev) and dist/ (installed package),
// so resolve them from this file - not from the folder the user runs the command in.
const projectRoot = path.join(__dirname, "..");

class App {
    public readonly server = express();
    public start(port: number): Server {
        // The form service reads this to build the payment form URL.
        process.env.PORT = String(port);

        this.server.set("view engine", "pug");
        this.server.set("views", path.join(projectRoot, "views"));
        this.server.use("/pages", express.static(path.join(projectRoot, "pages")));

        this.server.use(cors());
        this.server.use(express.json());

        // After express.json() so req.body is parsed when logged.
        this.server.use(logger.logReq);

        this.server.use(paymentController.router)
        this.server.use(pageController.router);

        // Must be registered last, after all routers.
        this.server.use(errorMiddleware.routeNotFound);
        this.server.use(errorMiddleware.catchAll);


        // Local only - not reachable from other machines on the network.
        return this.server.listen(port, "127.0.0.1");
    }
}

export function startServer(port: number): Server {
    const app = new App();
    return app.start(port);
}

// Started directly (npm start) - not imported by the CLI.
if (require.main === module) {
    const server = startServer(DEFAULT_PORT);
    server.on("listening", () => console.log(`Credit card service listening on port ${DEFAULT_PORT}..........`));
}