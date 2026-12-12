import mongoose from "mongoose";
import { HrOffer, HrOfferDefaults, OFFER_FIELDS, OFFER_STATUSES, DEFAULT_FIELDS } from "../models/hr/HrOffer.js";

// Offer letters (HR admin only): candidate details are saved here; the portal prints the letter.

const serverError = (res, err) => {
  console.error(err);
  res.status(500).json({ message: "Server error" });
};
const text = (v, max = 300) => String(v ?? "").trim().slice(0, max);

const fields = (b = {}) => {
  const f = {};
  for (const k of OFFER_FIELDS) f[k] = text(b[k], k === "terms" ? 5000 : 300);
  f.status = OFFER_STATUSES.includes(b.status) ? b.status : "Draft";
  return f;
};

export const listOffers = async (req, res) => {
  try {
    const [offers, d] = await Promise.all([HrOffer.find().sort({ createdAt: -1 }), HrOfferDefaults.findOne({ key: "company" })]);
    const defaults = {};
    if (d) for (const k of DEFAULT_FIELDS) defaults[k] = d[k];
    res.json({ offers, defaults: d ? defaults : null });
  } catch (err) { serverError(res, err); }
};

export const createOffer = async (req, res) => {
  try {
    const f = fields(req.body);
    if (!f.name || !f.designation) return res.status(400).json({ message: "Candidate name and designation are required" });
    const offer = await HrOffer.create({ ...f, createdBy: String(req.hrUser?.name || req.hrUser?.username || "") });
    res.status(201).json(offer);
  } catch (err) { serverError(res, err); }
};

export const updateOffer = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Offer letter not found" });
    const f = fields(req.body);
    if (!f.name || !f.designation) return res.status(400).json({ message: "Candidate name and designation are required" });
    const offer = await HrOffer.findByIdAndUpdate(req.params.id, f, { new: true, runValidators: true });
    if (!offer) return res.status(404).json({ message: "Offer letter not found" });
    res.json(offer);
  } catch (err) { serverError(res, err); }
};

export const deleteOffer = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Offer letter not found" });
    await HrOffer.deleteOne({ _id: req.params.id });
    res.json({ ok: true });
  } catch (err) { serverError(res, err); }
};

export const saveOfferDefaults = async (req, res) => {
  try {
    const set = {};
    for (const k of DEFAULT_FIELDS) set[k] = text(req.body?.[k], k === "terms" ? 5000 : 300);
    await HrOfferDefaults.updateOne({ key: "company" }, { $set: set }, { upsert: true });
    res.json(set);
  } catch (err) { serverError(res, err); }
};
