import mongoose from "mongoose";

const applicationSettingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    value: { type: String, required: true, trim: true }
  },
  { timestamps: true }
);

export default mongoose.model("ApplicationSetting", applicationSettingSchema);
