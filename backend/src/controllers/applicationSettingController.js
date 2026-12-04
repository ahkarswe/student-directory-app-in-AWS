import ApplicationSetting from "../models/ApplicationSetting.js";

const HEADER_NAME_KEY = "headerName";
const DEFAULT_HEADER_NAME = "Student Directory";

export const getHeaderName = async (_req, res, next) => {
  try {
    const setting = await ApplicationSetting.findOne({ key: HEADER_NAME_KEY }).lean();
    res.json({ headerName: setting?.value || DEFAULT_HEADER_NAME });
  } catch (error) {
    next(error);
  }
};

export const updateHeaderName = async (req, res, next) => {
  try {
    const headerName = typeof req.body.headerName === "string" ? req.body.headerName.trim() : "";

    if (!headerName || headerName.length > 80) {
      res.status(400);
      next(new Error("Header name must contain 1 to 80 characters"));
      return;
    }

    const setting = await ApplicationSetting.findOneAndUpdate(
      { key: HEADER_NAME_KEY },
      { $set: { value: headerName } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );

    res.json({ headerName: setting.value });
  } catch (error) {
    next(error);
  }
};
