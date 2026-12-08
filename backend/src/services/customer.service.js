const httpStatus = require("http-status");
const { Customer, Renewal, ReminderLog } = require("../models");
const ApiError = require("../utils/ApiError");
const mongoose = require("mongoose");
const {sendReminderEmail} = require("./email.service");
const { createAdminNotifications } = require("./notification.service");
const logger = require("../config/logger");





const createCustomer = async (customerBody) => {
   if (!customerBody.email) {
      throw new ApiError(httpStatus.BAD_REQUEST, "Customer email is required")
   }
   return Customer.create({ ...customerBody });
};




const getCustomerList = async(filter,{skip,limit}) =>{
   const [result,totalResult] = await Promise.all([
      Customer.find(filter).skip(skip).limit(limit).sort({createdAt: -1}),
      Customer.countDocuments(filter)
   ])
  

   return {
      result,
      totalResult
   }

}

const findCustomer = async (filter) => {
   if (typeof filter === "string") {

      return await Customer.findOne({ email: filter })
   }

   if (filter._id) {
      if (!mongoose.Types.ObjectId.isValid(filter._id)) {
         throw new ApiError(httpStatus.BAD_REQUEST, "Invalid customer ID format!");
      }
   }

   return await Customer.findOne(filter)
}






const updateCustomer = async(customerId,customerBody)=>{

   if (!mongoose.Types.ObjectId.isValid(customerId)) {
      throw new ApiError(httpStatus.BAD_REQUEST, "Invalid customer ID format!");
   }


   const updatedCustomer = await Customer.findByIdAndUpdate(customerId,customerBody,{
      new:true,
   });

   if(!updatedCustomer){
      throw new ApiError(httpStatus.BAD_REQUEST, "Customer update failed!!")
   }

   return updatedCustomer;
}





const deleteCustomer = async (customerId) => {
   if (!mongoose.Types.ObjectId.isValid(customerId)) {
      throw new ApiError(httpStatus.BAD_REQUEST, "Invalid customer ID format!");
   }

   await Promise.all([
      Customer.findByIdAndDelete(customerId),
      Renewal.deleteMany({ customerId }),
      ReminderLog.deleteMany({ customerId }),
   ]);

   return null;
}





const sendReminderToCustomer = async(customerId,msgBody) => {
   const customer = await Customer.findById(customerId);

   if(!customer){
      throw new ApiError(httpStatus.NOT_FOUND,"Customer not found");
   }

   if(!customer.email){
      throw new ApiError(httpStatus.BAD_REQUEST,"Customer does not have an email address");
   }

   await sendReminderEmail(customer.email,msgBody);

   try {
      await createAdminNotifications({
         title: "Reminder sent",
         content: `Sent a reminder email to ${customer.fullName} (${customer.email}).`,
         type: "manual-reminder",
         priority: "low",
      });
   } catch (error) {
      logger.error(`Failed to create manual reminder notification: ${error.message}`);
   }

   return true;

}


module.exports = {
   createCustomer,
   getCustomerList,
   findCustomer,
   updateCustomer,
   deleteCustomer,
   sendReminderToCustomer,

};