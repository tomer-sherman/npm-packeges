import { custom, z } from "zod";
import { ClientError } from "./client-error";

// Accepts http:// and https:// URLs only (e.g. http://localhost:3000/success).
const httpUrl = z.url({ protocol: /^https?$/, hostname: z.regexes.hostname });

const paymentFormSchema = z.object({
    price: z.number().positive(),
    description: z.string().min(1),
    customerDetails: z.string().min(1).max(100),
    items: z.array(z.string()),
    secret: z.string().min(1).max(255),
    custom: z.string().min(1).max(269).optional(),
    successUrl: httpUrl,
    failureUrl: httpUrl,

    webhookDelay: z.number().min(0).max(30000).default(5000).optional(),
    domainUrl: httpUrl
});

export class PaymentFormModel {

    public price: number;
    public description: string;
    public customerDetails: string;
    public items: string[];
    public secret: string;
    public custom: string;
    public successUrl: string;
    public failureUrl: string;

    // In ms
    public webhookDelay: number;
    public domainUrl: string;

    public constructor(form: PaymentFormModel) {
        this.price = form.price;
        this.description = form.description;
        this.customerDetails = form.customerDetails;
        this.items = form.items;
        this.secret = form.secret
        this.custom = form.custom;
        this.successUrl = form.successUrl;
        this.failureUrl = form.failureUrl;
        this.webhookDelay = form.webhookDelay
        this.domainUrl = form.domainUrl;
    }

    // Throws a 400 ClientError when the form is invalid.
    public validate(): void {
        const result = paymentFormSchema.safeParse(this);
        if (result.success) return;
        const message = result.error.issues
            .map(issue => `${issue.path.join(".")}: ${issue.message}`)
            .join(", ");
        throw new ClientError(400, message);
    }

}
