import { supabase } from "@/integrations/supabase/client";

/**
 * Asks the order-notify function to send the new order to the business WhatsApp. Fire and
 * forget: the order is already saved, and the function itself decides whether this order may
 * still be announced (once only, and only while it is new), so calling it twice is harmless.
 */
export const notifyOrder = (order_ref: string) => {
  supabase.functions.invoke("order-notify", { body: { order_ref } }).catch(() => undefined);
};
