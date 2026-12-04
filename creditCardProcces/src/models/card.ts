import { z } from "zod";
import { ClientError } from "./client-error";

// Luhn checksum - catches typos in the card number.
function passesLuhn(cardNumber: string): boolean {
    let sum = 0;
    for (let i = 0; i < cardNumber.length; i++) {
        let digit = Number(cardNumber[cardNumber.length - 1 - i]);
        if (i % 2 === 1) {
            digit *= 2;
            if (digit > 9) digit -= 9;
        }
        sum += digit;
    }
    return sum % 10 === 0;
}

// Test cards for simulating payments.
const APPROVED_TEST_CARD = "1111111111111111";
const DECLINED_TEST_CARD = "2222222222222222";

// A card is valid until the end of its expiry month.
function isNotExpired(expiry: string): boolean {
    const [month, year] = expiry.split("/").map(Number);
    const firstDayAfterExpiry = new Date(2000 + year, month, 1); // month is 1-based, so this is the next month
    return firstDayAfterExpiry > new Date();
}

const cardSchema = z.object({
    cardName: z.string().trim().min(2, "Cardholder name is required"),
    cardNumber: z.string()
        .regex(/^\d{13,19}$/, { message: "Card number must be 13-19 digits", abort: true })
        .refine(n => n !== DECLINED_TEST_CARD, { message: "Card was declined", abort: true })
        .refine(n => n === APPROVED_TEST_CARD || passesLuhn(n), "Card number is invalid"),
    expiry: z.string()
        .regex(/^(0[1-9]|1[0-2])\/\d{2}$/, { message: "Expiry must be in MM/YY format", abort: true })
        .refine(isNotExpired, "Card is expired"),
    cvv: z.string().regex(/^\d{3,4}$/, "CVV must be 3 or 4 digits"),
});

export class CardModel {

    public cardName: string;
    public cardNumber: string;
    public expiry: string;
    public cvv: string;

    public constructor(card: CardModel) {
        this.cardName = card.cardName;
        this.cardNumber = card.cardNumber;
        this.expiry = card.expiry;
        this.cvv = card.cvv;
    }

    // Throws a 400 ClientError when the card details are invalid.
    public validate(): void {
        const result = cardSchema.safeParse(this);
        if (result.success) return;
        const message = result.error.issues
            .map(issue => `${issue.path.join(".")}: ${issue.message}`)
            .join(", ");
        throw new ClientError(400, message);
    }

}
