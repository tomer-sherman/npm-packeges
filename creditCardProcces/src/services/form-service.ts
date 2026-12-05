import { PaymentFormModel } from "../models/payment-form";
import { sessionCache } from "./session-cache";

class FormService {

    public async generatePaymentForm(form: PaymentFormModel ): Promise<string> {

        // Validate the form
        form.validate();

        // Store session in the cache;
        const sessionUid = sessionCache.store(form);

        // PORT is set by startServer(), so the URL matches the port actually in use.
        const port = process.env.PORT || "3040";
        const paymentFormUrl = `http://localhost:${port}/api/form/` + sessionUid;

        return paymentFormUrl
    }

    

}

export const formService = new FormService();
