import { PaymentFormModel } from "../models/payment-form";
import { sessionCache } from "./session-cache";

class FormService {

    public async generatePaymentForm(form: PaymentFormModel ): Promise<string> {

        // Validate the form
        form.validate();

        // Store session in the cache;
        const sessionUid = sessionCache.store(form);

        const paymentFormUrl = "http://localhost:3040/api/form/" + sessionUid;

        return paymentFormUrl
    }

    

}

export const formService = new FormService();
