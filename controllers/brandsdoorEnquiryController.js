import { addBrandsdoorWebsiteLead, phone10 } from "../utils/crmLeads.js";

// POST /api/form/brandsdoor-enquiry
// The brandsdoor.in website (its own server route, which adds the x-api-key) sends every enquiry here,
// and it shows up in the Brandsdoor CRM as a New, unassigned website lead.
// Body: { name, phone, email?, company?, website?, service?, message?, page? }
export const createBrandsdoorEnquiry = async (req, res) => {
    try {
        const b = req.body || {};
        const str = (v) => (typeof v === "string" ? v.trim() : "");
        const name = str(b.name);
        const phone = str(b.phone || b.mobile || b.mobile_no);
        const email = str(b.email);

        if (name.length < 2) return res.status(400).json({ success: false, message: "Please enter your name" });
        if (phone10(phone).length !== 10) return res.status(400).json({ success: false, message: "Please enter a valid 10-digit mobile number" });
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ success: false, message: "Please enter a valid email" });

        const lead = await addBrandsdoorWebsiteLead({
            name, phone, email,
            company: str(b.company), website: str(b.website), service: str(b.service),
            message: str(b.message), page: str(b.page),
        });
        res.status(201).json({ success: true, message: "Thanks! Our team will call you soon.", id: lead?.id, repeat: !!lead?.repeat });
    } catch (err) {
        console.error("Brandsdoor enquiry failed:", err);
        res.status(500).json({ success: false, message: "Could not save your enquiry. Please try again or WhatsApp us." });
    }
};
