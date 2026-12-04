import express from "express";
import cors from "cors"
import { pageController } from "./controllers/page-controller";
import { logger } from "./middleware/log-middleware";
import path from "path";
import { paymentController } from "./controllers/payment-controller";
import { errorMiddleware } from "./middleware/error-middleware";

class App {
    public readonly server = express();
    public start(): void {
        this.server.set("view engine", "pug");
        this.server.set("views", path.join(process.cwd(), "views"));
        this.server.use("/pages", express.static(path.join(process.cwd(), "pages")));

        this.server.use(logger.logReq);


        this.server.use(cors());
        this.server.use(express.json());

        this.server.use(paymentController.router)
        this.server.use(pageController.router);

        // Must be registered last, after all routers.
        this.server.use(errorMiddleware.routeNotFound);
        this.server.use(errorMiddleware.catchAll);


        this.server.listen("3040", () => console.log("Listening..."));
    }
}

const app = new App();
app.start();