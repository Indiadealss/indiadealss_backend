import mongoose from "mongoose";
import Property from '../models/Property.js';
import { generateDescription, generateFAQ } from "../utils/generateDescription.js";
import Feature from "../models/Feature.js";
import Mapping from "../models/Maping.js";


export const createPropertyBasic = async (req, res) => {
  try {
    const { owner, location, purpose } = req.body;

    const tempId = new mongoose.Types.ObjectId();
    

    const payload = {
      _id: tempId,
      owner,
      location,
      purpose
    };

    

    const property = await Property.create(payload);

    res.status(201).json({
      success: true,
      propertyId: property._id
    });

  } catch (error) {
  console.error("Create Basic Error:", error);
  res.status(500).json({
    success: false,
    message: error.message
  });
}
};

export const updateProperty = async (req, res) => {
  try {
    const { id } = req.params;

    const data = { ...req.body };

    // ❌ prevent overwrite
    delete data.images;
    delete data.video;

    const updated = await Property.findByIdAndUpdate(
      id,
      { $set: data },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ success: false, message: "Property not found" });
    }

    res.json({ success: true, property: updated });

  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

export const uploadImage = async (req, res) => {
  try {
    const { id } = req.params;

    if (!req.file) {
      return res.status(400).json({ success: false, message: "No file uploaded" });
    }

    // 🔑 S3 key
    const fileKey = req.file.key;

    const cloudfrontUrl = `https://d3eoh63gynpjzh.cloudfront.net/${fileKey}`;

    const imageObj = {
      src: cloudfrontUrl,
      type: req.body.type || "general",
      fields: []
    };

    const property = await Property.findByIdAndUpdate(
      id,
      { $push: { images: imageObj } },
      { new: true }
    );

    const newImage = property.images[property.images.length - 1];

    res.json({
      success: true,
      image: newImage
    });

  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

export const uploadVideo = async (req, res) => {
  try {
    const { id } = req.params;

    if (!req.file) {
      return res.status(400).json({ success: false, message: "No video uploaded" });
    }

    // 🔑 S3 key
    const fileKey = req.file.key;

    const cloudfrontUrl = `https://d3eoh63gynpjzh.cloudfront.net/${fileKey}`;

    const PropertyVideo = await Property.findByIdAndUpdate(id, {
      $push: { video: { src: cloudfrontUrl } }
    });

     const newVideo = PropertyVideo.video[PropertyVideo.video.length - 1];
    
    console.log(newVideo);
    
    res.json({ success: true, video:newVideo });

  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};


export const updateImageMeta = async (req, res) => {
  try {
    const { id, imageId } = req.params;
    const { type, fields } = req.body;

    // a project has only one cover image: the current cover goes back to "general"
    if (type === "cover") {
      await Property.updateOne(
        { _id: id },
        { $set: { "images.$[c].type": "general" } },
        { arrayFilters: [{ "c.type": "cover" }] }
      );
    }

    await Property.updateOne(
      { _id: id, "images._id": imageId },
      {
        $set: {
          "images.$.type": type,
          "images.$.fields": fields || []
        }
      }
    );

    res.json({ success: true });

  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

export const publishProperty = async (req, res) => {
  try {
    const { id } = req.params;
    const {purpose} = req.body

    console.log(id,purpose , 'this is the purpose and id');
    

    const payload = {
      status:"active"
    }

    const shortId = id.toString().slice(-5).toLowerCase();
    if (purpose === "Project") {
      payload.npxid = shortId;
    } else {
      payload.spid = shortId;
    }

    await Property.findByIdAndUpdate(id, {
      $set: payload
    });

    res.json({ success: true });

  } catch (error) {
    console.log(error,error.message , 'this is the error');
    
    res.status(500).json({ success: false });
  }
};

export const createProperty = async (req, res) => {
  try {



    const { owner, faqanswer, location, imageTypes, purpose, projectname, Buldingfeature, rera, officeUnits, description, projecttitle, titleDescription, projectdeveloper, ...propertyData } = req.body;

    const generateShortId = (objectId) => {
      return objectId
        .toString()
        .slice(-5)
        .toLowerCase();
    };


    if (!owner || !mongoose.Types.ObjectId.isValid(owner)) {
      return res.status(400).json({ success: false, message: "Valid owner ID is required" });
    }

    if (!location) {
      return res.status(400).json({ success: false, message: "Location is required" });
    }

    if (!req.body.npxid) {
      delete req.body.npxid;
    }


    const imageTypesArray = Array.isArray(imageTypes)
      ? imageTypes
      : imageTypes
        ? [imageTypes]
        : [];

    const fileFields = [];
    Object.keys(req.body).forEach((key) => {
      if (key.startsWith("fields_")) {
        const index = Number(key.split("_")[1]);
        try {
          fileFields.push({
            index,
            fields: JSON.parse(req.body[key]),
          })
        } catch {
          fileFields.push({ index, fields: [] })
        }

        delete propertyData[key];
      }
    });
    // Map images if uploaded
    if (req.files && req.files.images) {
      // console.log(req.files,req.files.imageTypes,req.imageTypes)
      propertyData.images = req.files.images.map((file, index) => {
        const matchedFields = fileFields.find((f) => f.index === index);
        return { src: file.location, type: imageTypesArray[index] || "general", fields: matchedFields ? matchedFields.fields : [] }
      });

    } else {
      // No image uploaded
      propertyData.images = [{ src: 'No image uploaded' }];
    }

    // Map videos if uploaded
    if (req.files && req.files.video) {
      propertyData.video = req.files.video.map((file) => ({ src: file.location }));
    } else {
      // No video uploaded
      propertyData.video = [{ src: 'No image uploaded' }]
    }

    const formattedLocation = Array.isArray(location) ? location[0] : location;


    console.log('Buldingfeature:', Buldingfeature);

    // ************* AI GENERATION LOGIC *************
    if (purpose === "Project") {
      let featureIds = [];

      if (Array.isArray(Buldingfeature)) {
        featureIds = Buldingfeature;
      } else if (typeof Buldingfeature === "string" && Buldingfeature.trim() !== "") {
        try {
          featureIds = JSON.parse(Buldingfeature);
        } catch (error) {
          featureIds = [Buldingfeature];
        }
      }

      console.log("📦 Final Feature IDs:", featureIds);

      // Fetch names from DB
      const featureDocs = await Feature.find({ _id: { $in: featureIds } });

      const featureNames = featureDocs.map(feat => feat.name);



      // Generate description using names (NOT JSON.parse)
      propertyData.projectDescription = description;

      console.log(faqanswer, typeof (faqanswer), Array.isArray(faqanswer), 'fdjslkjlsfdjldsflannsdaiof')

      // Proper FAQ Handling
      if (faqanswer) {
        try {
          const parsedFaq =
            typeof faqanswer === "string"
              ? JSON.parse(faqanswer)
              : faqanswer;

          propertyData.faq = parsedFaq;
        } catch (err) {
          console.error("Invalid FAQ format:", err);
          propertyData.faq = {};
        }
      } else {
        propertyData.faq = {};
      }
      propertyData.rera = rera;
      propertyData.officeUnits = officeUnits;
      propertyData.projecttitle = projecttitle;
      propertyData.titleDescription = titleDescription;
      propertyData.projectdeveloper = projectdeveloper;
    }
    else {
      propertyData.projectDescription = description;
    }

    propertyData.purpose = purpose;
    propertyData.Buldingfeature = Buldingfeature;
    propertyData.projectname = projectname

    const tempId = new mongoose.Types.ObjectId();
    const shortId = await generateShortId(tempId);

    const payload = {
      _id: tempId,
      owner,
      location: formattedLocation,
      ...propertyData,
    };


    if (purpose === "Project") {
      payload.npxid = shortId;   // example: NPX4A91F

      const parseLocation = JSON.parse(location).Address;
      const cleanedAddress = parseLocation.split(",").slice(1).join(",").trim();

      const findLocation = await Mapping.updateOne({ address: cleanedAddress }, { $set: { "npxid": payload.npxid } });

      console.log(findLocation);

    } else {
      payload.spid = shortId;     // example: SP4A91F
    }

    const property = await Property.create(payload);


    res.status(201).json({ success: true, property });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: 'Server Error', error: error.message });
  }
};


export const updatePropertyById = async (req, res) => {
  try {
    const { id } = req.params;

    let data = { ...req.body };
    console.log(data,'data issdsflsafd  sdah asas');
    
    // 🔥 REMOVE ONLY RESTRICTED FIELDS
    const restrictedFields = [
      "owner",
      "_id",
      "createdAt",
      "__v"
    ];

    restrictedFields.forEach(field => {
      delete data[field];
    });

    // optional: images & video handle separately
    delete data.images;
    delete data.video;
    

    const updated = await Property.findByIdAndUpdate(
      id,
      { $set: data },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({
        success: false,
        message: "Property not found"
      });
    }

    res.json({ success: true, property: updated });

  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};



export const deleteImage = async (req, res) => {
  try {
    const { id, imageId } = req.params;

    const property = await Property.findById(id);

    if (!property) {
      return res.status(404).json({ success: false, message: "Property not found" });
    }

    const image = property.images.id(imageId);

    if (!image) {
      return res.status(404).json({ success: false, message: "Image not found" });
    }

    // 🔥 (optional but recommended) delete from S3
    // const fileKey = image.src.split(".com/")[1];
    // await s3.deleteObject({ Bucket: process.env.BUCKET, Key: fileKey }).promise();

    // remove from DB
    image.deleteOne();

    await property.save();

    const updatedProperty = await Property.findById(id);

    res.json({ success: true, message: "Image deleted", data:updatedProperty });

  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};


export const deleteVideo = async (req, res) => {
  try {
    const { id, videoId } = req.params;

    const property = await Property.findById(id);

    if (!property) {
      return res.status(404).json({ success: false, message: "Property not found" });
    }
console.log(videoId);

    const video = property.video.id(videoId);

    if (!video) {
      return res.status(404).json({ success: false, message: "Video not found" });
    }

    // 🔥 optional S3 delete
    // const fileKey = video.src.split(".com/")[1];
    // await s3.deleteObject({ Bucket: process.env.BUCKET, Key: fileKey }).promise();

    video.deleteOne();

    const updatedProperty = await Property.findById(id);

    await property.save();

    res.json({ success: true, message: "Video deleted", data:updatedProperty });

  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};


// export const getAllProperties = (req, res) => {
//   res.send("All properties");
// };

export const getAllProperties = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;
    const slug = req.query.slug || '';

    const filterForm= req.body;

    console.log(page,'this is the filter form');
    

    console.log(slug);
    


    const {
      location = '',
      projectname = '',
      purpose = '',
      property = '',
      propertytype = '',
      ownership = '',
      furnishing = '',
      minPrice = '',
      maxPrice = '',
      bedroom = '',
      bathroom = '',
    } = req.query;

    // Build a dynamic filter object
    const filter = {};

    console.log(location,'this is the location');
    

  // NORMALIZE LOCATION
const normalizedLocation = location?.toLowerCase().replace("-", " ");

// LOCATION FILTER
if (
  normalizedLocation &&
  normalizedLocation !== "all india" &&
  normalizedLocation !== "all"
) {
  filter.$and = [
    ...(filter.$and || []),
    {
      $or: [
        // CASE 1: location is object
        { "location.City": { $regex: normalizedLocation, $options: "i" } },
        { "location.Address": { $regex: normalizedLocation, $options: "i" } },

        // CASE 2: location is array
        { "location.0.City": { $regex: normalizedLocation, $options: "i" } },
        { "location.0.Address": { $regex: normalizedLocation, $options: "i" } },

        // CASE 3: location stored as string (BAD DATA but handle it)
        { location: { $regex: normalizedLocation, $options: "i" } }
      ]
    }
  ];
}

// PURPOSE
if (purpose) {
  filter.purpose = purpose;
}

// PROPERTY
if (property) {
  const typesArray = property.split(',').map(v => v.trim());
  filter.property = {
    $in: typesArray.map(v => new RegExp(`^${v}$`, 'i'))
  };
}

// PROPERTY TYPE (FIXED)
if (propertytype) {
  const typesArray = propertytype.split(',').map(v => v.trim());
  filter.propertyType = {
    $in: typesArray.map(v => new RegExp(`^${v}$`, 'i'))
  };
}

// PRICE
if (minPrice || maxPrice) {
  const priceConditions = [];

  if (minPrice) {
    priceConditions.push({
      $gte: [{ $toDouble: "$price" }, Number(minPrice)]
    });
  }

  if (maxPrice) {
    priceConditions.push({
      $lte: [{ $toDouble: "$price" }, Number(maxPrice)]
    });
  }

  filter.$expr = { $and: priceConditions };
}

// REQUIRED IDS
filter.$and = [
  ...(filter.$and || []),
  {
    $or: [
      { npxid: { $exists: true, $ne: "" } },
      { spid: { $exists: true, $ne: "" } }
    ]
  }
];

// Only admin-approved properties are shown on the public site
filter.approvalStatus = "approved";

    // Fetch properties using filter
    console.dir(filter, { depth: null });

    const properties = await Property.find(filter)
      .populate('owner', 'name mobile email -_id')
      .populate("Buldingfeature", "name icon")
      .populate("amenitie", "name icon label")
      .populate("addFeature", "name icon label")
      .populate("propertyfeature", "name icon label")
      .populate("overlo","name label icon")
      .populate("otherrooms", "name label icon")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const total = await Property.countDocuments(filter);

    // console.log("TOTAL PROPERTIES FOUND:", properties, total);
    // console.log("PROPERTIES FETCHED IN THIS PAGE:", properties.length);

    res.status(200).json({
      data: properties,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      totalItems: total
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: error.message })
    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: error.errors
      })
    }
  }
};

export const getOnlyProperties = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;
    const slug = req.query.slug || '';

    const filterForm= req.body;

    console.log(page,'this is the filter form');
    

    console.log(slug);
    


    const {
      location = '',
      projectname = '',
      purpose = '',
      property = '',
      propertytype = '',
      ownership = '',
      furnishing = '',
      minPrice = '',
      maxPrice = '',
      bedroom = '',
      bathroom = '',
    } = req.query;

    // Build a dynamic filter object
    const filter = {};

    console.log(location,'this is the location');
    

  // NORMALIZE LOCATION
const normalizedLocation = location?.toLowerCase().replace("-", " ");

// LOCATION FILTER
if (
  normalizedLocation &&
  normalizedLocation !== "all india" &&
  normalizedLocation !== "all"
) {
  filter.$and = [
    ...(filter.$and || []),
    {
      $or: [
        // CASE 1: location is object
        { "location.City": { $regex: normalizedLocation, $options: "i" } },
        { "location.Address": { $regex: normalizedLocation, $options: "i" } },

        // CASE 2: location is array
        { "location.0.City": { $regex: normalizedLocation, $options: "i" } },
        { "location.0.Address": { $regex: normalizedLocation, $options: "i" } },

        // CASE 3: location stored as string (BAD DATA but handle it)
        { location: { $regex: normalizedLocation, $options: "i" } }
      ]
    }
  ];
}

// PURPOSE
if (purpose) {
  filter.purpose = purpose;
}

// PROPERTY
if (property) {
  const typesArray = property.split(',').map(v => v.trim());
  filter.property = {
    $in: typesArray.map(v => new RegExp(`^${v}$`, 'i'))
  };
}

// PROPERTY TYPE (FIXED)
if (propertytype) {
  const typesArray = propertytype.split(',').map(v => v.trim());
  filter.propertyType = {
    $in: typesArray.map(v => new RegExp(`^${v}$`, 'i'))
  };
}

// PRICE
if (minPrice || maxPrice) {
  const priceConditions = [];

  if (minPrice) {
    priceConditions.push({
      $gte: [{ $toDouble: "$price" }, Number(minPrice)]
    });
  }

  if (maxPrice) {
    priceConditions.push({
      $lte: [{ $toDouble: "$price" }, Number(maxPrice)]
    });
  }

  filter.$expr = { $and: priceConditions };
}

// REQUIRED IDS
filter.$and = [
  ...(filter.$and || []),
  {
    $or: [
      { spid: { $exists: true, $ne: "" } }
    ]
  }
];

// Only admin-approved properties are shown on the public site
filter.approvalStatus = "approved";

    // Fetch properties using filter
    console.dir(filter, { depth: null });

    const properties = await Property.find(filter)
      .populate('owner', 'name mobile email -_id')
      .populate("Buldingfeature", "name icon")
      .populate("amenitie", "name icon label")
      .populate("addFeature", "name icon label")
      .populate("propertyfeature", "name icon label")
      .populate("overlo","name label icon")
      .populate("otherrooms", "name label icon")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const total = await Property.countDocuments(filter);

    // console.log("TOTAL PROPERTIES FOUND:", properties, total);
    // console.log("PROPERTIES FETCHED IN THIS PAGE:", properties.length);

    res.status(200).json({
      data: properties,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      totalItems: total
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: error.message })
    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: error.errors
      })
    }
  }
};


export const getProjectNames = async (req, res) => {
  try {
    const projects = await Property.find({ npxid: { $exists: true, $ne: "" } })
      .select("projectname location npxid availabestatus property"); // only project name

      console.log(projects);
      
    res.status(200).json({
      success: true,
      count: projects.length,
      data: projects,
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};



export const getProperty = async (req, res) => {
  try {
    // const id ="68c14e6f35abf4f09e96e848"
    const { id } = req.params; // this works only if route has "/:id"
    const property = await Property.findById(id)
      .populate("owner", "name email mobile updatedAt")
      .populate("Buldingfeature", "name icon")
      .populate("amenitie", "name icon label");

    if (!property) {
      return res.status(404).json({ message: "Property not found" });
    }

    res.status(200).json(property);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getPropertyByRera = async (req, res) => {
  try {
    // const id ="68c14e6f35abf4f09e96e848"
    const { npxid } = req.params; // this works only if route has "/:id"

    console.log(npxid);

    const property = await Property.findOne({ npxid })
      .populate("owner", "name email mobile updatedAt")
      .populate("Buldingfeature", "name icon")
      .populate("amenitie", "name icon label");

    if (!property) {
      return res.status(404).json({ message: "Property not found" });
    }

    res.status(200).json(property);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};


export const getPropertyByspid = async (req, res) => {
  try {
    const { spid } = req.params; // this works only if route has "spid"

    console.log(spid);

    const property = await Property.findOne({ spid })
      .populate("owner", "name email mobile updatedAt")
      .populate("Buldingfeature", "name icon")
      .populate("amenitie", "name icon label")
      .populate("overlo","name label icon")
      .populate("otherrooms", "name label icon");

    if (!property) {
      return res.status(404).json({ message: "Property not found" });
    }

    res.status(200).json(property);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};


export const getAllProjects = async (req, res) => {
  try {

    const {
      page = 1,
      limit = 12,
      city,
      propertyType,
      status,
      search,
    } = req.query;

    let query = {
      npxid: { $exists: true, $ne: "" },
      purpose: "Project",
      approvalStatus: "approved",
    };

    // CITY
    if (city && city !== "All") {

      query.$or = [
        {
          "location.City": {
            $regex: city,
            $options: "i",
          },
        },
        {
          location: {
            $regex: city,
            $options: "i",
          },
        },
      ];
    }

  // PROPERTY TYPE
if (
  propertyType &&
  propertyType !== "All"
) {
  query.property = {
    $regex: propertyType,
    $options: "i",
  };
}

    // STATUS
    if (status && status !== "All") {
      query.availabestatus = {
        $regex: status,
        $options: "i",
      };
    }

    // SEARCH
    if (search) {

      query.$and = [
        ...(query.$and || []),

        {
          $or: [
            {
              projectname: {
                $regex: search,
                $options: "i",
              },
            },
          ],
        },
      ];
    }

    const skip =
      (Number(page) - 1) * Number(limit);

    const projects = await Property.find(query)
      .select(`
        projectname
        projecttitle
        location
        property
        images
        price
        propertyType
        availabestatus
        description
        npxid
      `)
      .skip(skip)
      .limit(Number(limit))
      .sort({ createdAt: -1 });

    const totalProjects =
      await Property.countDocuments(query);

    res.status(200).json({
      success: true,

      pagination: {
        currentPage: Number(page),
        totalPages: Math.ceil(
          totalProjects / limit
        ),
        totalProjects,
      },

      data: projects,
    });

  } catch (error) {

    res.status(500).json({
      success: false,
      message: error.message,
    });

  }
};

// ── Admin: property approval workflow ──────────────────────────────────────

export const getPendingProperties = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const filter = { approvalStatus: req.query.status || "pending" };

    const properties = await Property.find(filter)
      .populate("owner", "name mobile email you_are company_name")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const total = await Property.countDocuments(filter);

    res.status(200).json({
      success: true,
      data: properties,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      totalItems: total,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const approveProperty = async (req, res) => {
  try {
    const { id } = req.params;

    const property = await Property.findByIdAndUpdate(
      id,
      { $set: { approvalStatus: "approved", rejectionReason: "" } },
      { new: true }
    );

    if (!property) {
      return res.status(404).json({ success: false, message: "Property not found" });
    }

    res.status(200).json({ success: true, property });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const rejectProperty = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason = "" } = req.body;

    // Bulk-uploaded projects are deleted on reject — nobody needs to fix and resubmit
    // them (the uploader can upload again). Users' own listings are kept as "rejected"
    // so they can see the reason and edit.
    const bulk = await Property.findOneAndDelete({ _id: id, bulkUploaded: true });
    if (bulk) {
      return res.status(200).json({ success: true, deleted: true, message: `${bulk.projectname || "Project"} rejected and deleted` });
    }

    const property = await Property.findByIdAndUpdate(
      id,
      { $set: { approvalStatus: "rejected", rejectionReason: reason } },
      { new: true }
    );

    if (!property) {
      return res.status(404).json({ success: false, message: "Property not found" });
    }

    res.status(200).json({ success: true, property });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};


// ---------- similar projects ----------
// Projects like the one being viewed, for the "Similar Projects" row on the project page:
// same city, sector, property kind (residential / commercial), budget and status score higher.

const firstLocation = (loc) => {
  let l = loc;
  if (typeof l === "string") {
    try { l = JSON.parse(l); } catch { return { Address: l }; }
  }
  if (Array.isArray(l)) l = l[0];
  if (typeof l === "string") {
    try { l = JSON.parse(l); } catch { return { Address: l }; }
  }
  return l && typeof l === "object" ? l : {};
};

const lower = (v) => String(v || "").trim().toLowerCase();

// "Sector 150" from an address, to match projects in the same pocket
const sectorOf = (loc) => {
  const m = `${loc.Locality || ""} ${loc.Sector || ""} ${loc.Address || ""}`.match(/sector[\s-]*(\d+[a-z]?)/i);
  return m ? m[1].toLowerCase() : "";
};

// Lowest price in rupees from text like "₹ 2.4 - 4.25 Cr", "85 L - 1.2 Cr" or "8500000"; 0 if unknown
const minPrice = (p) => {
  const m = String(p || "").replace(/,/g, "").match(/(\d+(?:\.\d+)?)\s*(cr|crore|l|lac|lakh|lakhs|k)?/i);
  if (!m) return 0;
  const n = Number(m[1]);
  let unit = lower(m[2]);
  // "2.4 - 4.25 Cr": the unit is written once, at the end
  if (!unit) unit = lower(String(p).match(/(cr|crore|lac|lakh|l)\b/i)?.[1]);
  const mult = unit.startsWith("c") ? 1e7 : unit.startsWith("l") ? 1e5 : unit === "k" ? 1e3 : 1;
  const v = n * mult;
  return v >= 10000 ? v : 0;
};

const SIMILAR_FIELDS = "npxid projectname projecttitle images location price Possession availabestatus rera property propertyType unitData projectdeveloper updatedAt";

export const getSimilarProjects = async (req, res) => {
  try {
    const { npxid } = req.params;
    const limit = Math.min(Math.max(Number(req.query.limit) || 12, 1), 24);
    const base = await Property.findOne({ npxid }).select(SIMILAR_FIELDS).lean();
    if (!base) return res.status(404).json({ success: false, message: "Project not found" });

    const bLoc = firstLocation(base.location);
    const bCity = lower(bLoc.City);
    const bSector = sectorOf(bLoc);
    const bKind = lower(base.property);
    const bPrice = minPrice(base.price);
    const bStatus = lower(base.availabestatus);
    const bDev = lower(base.projectdeveloper);

    const candidates = await Property.find({
      _id: { $ne: base._id },
      purpose: "Project",
      approvalStatus: "approved",
      npxid: { $exists: true, $ne: "" },
    }).select(SIMILAR_FIELDS).sort({ updatedAt: -1 }).limit(400).lean();

    // a card needs a picture: projects without one are left out
    const hasImage = (p) => Array.isArray(p.images) && p.images.some((i) => i?.src);
    const scored = candidates.filter(hasImage).map((p) => {
      const loc = firstLocation(p.location);
      let score = 0;
      if (bCity && lower(loc.City) === bCity) score += 4;
      if (bSector && sectorOf(loc) === bSector) score += 2;
      if (bKind) score += lower(p.property) === bKind ? 3 : -3;
      const price = minPrice(p.price);
      if (bPrice && price) {
        const ratio = Math.max(bPrice, price) / Math.min(bPrice, price);
        if (ratio <= 1.5) score += 3;
        else if (ratio <= 2.5) score += 1;
      }
      if (bStatus && lower(p.availabestatus) === bStatus) score += 1;
      if (bDev && lower(p.projectdeveloper) === bDev) score += 1;
      return { p, loc, score };
    }).filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || new Date(b.p.updatedAt) - new Date(a.p.updatedAt))
      .slice(0, limit);

    // only what a card needs
    const data = scored.map(({ p, loc }) => {
      const imgs = Array.isArray(p.images) ? p.images : [];
      const cover = imgs.find((i) => i.type === "cover") || imgs.find((i) => i.type === "general") || imgs[0];
      return {
        _id: p._id,
        npxid: p.npxid,
        projectname: p.projectname || p.projecttitle || "",
        image: cover?.src || "",
        city: loc.City || "",
        locality: loc.Locality || (sectorOf(loc) ? `Sector ${sectorOf(loc).toUpperCase()}` : ""),
        address: loc.Address || "",
        price: p.price || "",
        Possession: p.Possession || "",
        availabestatus: p.availabestatus || "",
        rera: !!p.rera,
        property: p.property || "",
        bhk: [...new Set((Array.isArray(p.unitData) ? p.unitData : []).map((u) => u?.specs?.bhk).filter(Boolean))],
        propertyType: p.propertyType || [],
      };
    });
    res.status(200).json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
