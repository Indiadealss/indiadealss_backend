import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { TENANTS, currentTenant } from './hrTenant.js';

dotenv.config();

// The HR & attendance app keeps each company in its own database, away from the property portal.
//   IndiaDeals: HR_MONGO_URI, or the main cluster (MONGO_URI) with database "indiadeals_hr"
//   Brandsdoor: HR_BRANDSDOOR_MONGO_URI, or the HR / main cluster with database "hr_brandsdoor"
const connect = (label, uri, dbName) => {
    const conn = dbName ? mongoose.createConnection(uri, { dbName }) : mongoose.createConnection(uri);
    conn.on('connected', () => console.log(`✅ HR MongoDB connected (${label}: ${conn.name})`));
    conn.on('error', (error) => console.error(`HR MongoDB connection error (${label}):`, error.message));
    return conn;
};

export const hrConnections = {
    indiadeals: process.env.HR_MONGO_URI
        ? connect('IndiaDeals', process.env.HR_MONGO_URI)
        : connect('IndiaDeals', process.env.MONGO_URI, 'indiadeals_hr'),
    brandsdoor: process.env.HR_BRANDSDOOR_MONGO_URI
        ? connect('Brandsdoor', process.env.HR_BRANDSDOOR_MONGO_URI)
        : connect('Brandsdoor', process.env.HR_MONGO_URI || process.env.MONGO_URI, 'hr_brandsdoor'),
};
for (const t of Object.keys(TENANTS)) if (!hrConnections[t]) throw new Error(`No HR database for "${t}"`);

// The connection of the company the current request belongs to
export const tenantConnection = () => hrConnections[currentTenant()];

// A model that works on the current company's database. It is registered on every company's
// connection up front (so populate() finds its refs there), and each use (HrEmployee.find,
// new HrEmployee(...), ...) goes to the model on the current request's connection.
const tenantModel = (name, schema) => {
    const models = Object.fromEntries(Object.entries(hrConnections).map(([t, conn]) => [t, conn.model(name, schema)]));
    const current = () => models[currentTenant()];
    return new Proxy(function TenantModel() {}, {
        get: (target, prop) => {
            const model = current();
            const value = Reflect.get(model, prop, model);
            return typeof value === 'function' && prop !== 'prototype' ? value.bind(model) : value;
        },
        set: (target, prop, value) => Reflect.set(current(), prop, value),
        has: (target, prop) => prop in current(),
        construct: (target, args) => new (current())(...args),
        apply: (target, thisArg, args) => current()(...args),
        getPrototypeOf: () => Object.getPrototypeOf(current()),
    });
};

// Models are made with hrDB.model(name, schema), as before; connection-level calls
// (asPromise, close, name ...) go to the current company's connection.
const hrDB = new Proxy({ model: tenantModel }, {
    get: (target, prop) => {
        if (prop in target) return target[prop];
        const conn = tenantConnection();
        const value = Reflect.get(conn, prop, conn);
        return typeof value === 'function' ? value.bind(conn) : value;
    },
});

export default hrDB;
