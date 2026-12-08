import AWS from "aws-sdk";
import axios from "axios";

//configure AWS SNS
AWS.config.update({
  region: "ap-south-1", // change to your region
  accessKeyId: process.env.AWS_ACCESS_KEY_ID,
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
});

const sns = new AWS.SNS({apiVersion:"2010-03-31"});

// In-memory store (for testing,use Redis/DB in prod)
export const otpStore = {};

export const sendOtpSms = async (mobile) => {
  
    
    if(!mobile) {
      throw new Error("Mobile Number is Required");
      
    }

    const otp = Math.floor(1000 + Math.random() * 9000);
    otpStore[mobile] = otp;
    await sendOtpText(mobile, otp);
    return otp;
};

// Sends an OTP the caller made, with the same DLT template (also used by the HR / CRM login)
export const sendOtpText = async (mobile, otp) => {
try {
   const message = `Your verification OTP is ${otp}. Please do not share it with anyone.

- Team IndiaDeals Group`;

    const url = "http://nimbusit.biz/api/SmsApi/SendSingleApi"
    const params = {
      UserID: "DSIbiz",
      Password: "Gi5u?R?b",
      SenderID: "INDLS",
      Phno: mobile,
      Msg: message,
      EntityID:"1701176562792196286",
      TemplateID:"1707177243494066051"
    };

    const response = await axios.get(url, {params})
    console.log("SMS API Response:", response.data,otpStore);
    
    return otp
    
  } catch (err) {
    console.error("Error while sending sms:", err.message);
    throw new Error("Falled to send otp: " + err.message)
  }
};

// Brandsdoor's own SMS account (sender BDDSPL). Each message must match its DLT template exactly, spaces included.
const sendBrandsdoorSms = async (mobile, message, templateId) => {
  const params = {
    UserID: "Deepubiz",
    Password: "ynny9542YN",
    SenderID: "BDDSPL",
    Phno: mobile,
    Msg: message,
    EntityID: "1701169804142775424",
    TemplateID: templateId,
  };
  const response = await axios.get("http://nimbusit.biz/api/SmsApi/SendSingleApi", { params });
  return response.data;
};

// Brandsdoor CRM login OTP
export const sendBrandsdoorCrmOtp = async (mobile, otp) => {
  try {
    const data = await sendBrandsdoorSms(mobile, `OTP for login to crm is ${otp} . Do not share it with anyone. BDDGTL`, "1707169944518915650");
    console.log("Brandsdoor CRM OTP SMS:", data);
    return otp;
  } catch (err) {
    console.error("Error while sending Brandsdoor CRM OTP:", err.message);
    throw new Error("Failed to send OTP: " + err.message);
  }
};

// Brandsdoor CRM: tell a team member a lead was assigned to them
export const brandsdoorLeadAssignedText = (name, leadId, clientName) =>
  `Dear ${name} a lead assigned with you Lead ID: ${leadId} ${clientName} .please Follow Up new client. BRANDSDOOR DIGITAL SERVICES`;
export const sendBrandsdoorLeadAssignedSms = async (mobile, name, leadId, clientName) => {
  const data = await sendBrandsdoorSms(mobile, brandsdoorLeadAssignedText(name, leadId, clientName), "1707170000982707023");
  console.log("Brandsdoor lead-assigned SMS:", data);
  return data;
};

export const sendmessage = async (lead,property,propertyOwner) => {
  
    
    
try {
   const message = `Hi, there is an enquiry to buy property in ${property.projectname}. Here are the buyer contact details: ${lead.Name} +91-${lead.PhoneNumber}. Team BRANDSDOOR.`;

   
    const url = "http://nimbusit.biz/api/SmsApi/SendSingleApi"
    const params = {
      UserID: "Deepubiz",
      Password: "ynny9542YN",
      SenderID: "BDDSRV",
      Phno: '+919818763100',
      Msg: message,
      EntityID:"1701169804142775424",
      TemplateID:"1707177193264120820"
    };

    // console.log("SMS API Request Params:", params);

    const response = await axios.get(url, {params,headers: {
    "Content-Type": "text/plain"
  }})
    
    
    return response
    
  } catch (err) {
    console.error("Error while sending sms:", err.message);
    throw new Error("Falled to send otp: " + err.message)
  }
};


export const sendHompagemessage = async (lead,leadData) => {
  
    
    
try {
   const message = `Hi, there is an enquiry to buy property in ${lead.projectname}. Here are the buyer contact details: ${lead.Name} +91-${lead.PhoneNumber}. Team BRANDSDOOR.`;

   
    const url = "http://nimbusit.biz/api/SmsApi/SendSingleApi"
    const params = {
      UserID: "Deepubiz",
      Password: "ynny9542YN",
      SenderID: "BDDSRV",
      Phno: '+919818763100',
      Msg: message,
      EntityID:"1701169804142775424",
      TemplateID:"1707177193264120820"
    };

    // console.log("SMS API Request Params:", params);

    const response = await axios.get(url, {params,headers: {
    "Content-Type": "text/plain"
  }})
    
    
    return response
    
  } catch (err) {
    console.error("Error while sending sms:", err.message);
    throw new Error("Falled to send otp: " + err.message)
  }
};