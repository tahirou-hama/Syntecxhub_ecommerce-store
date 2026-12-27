const VALIDATION_SOURCES = new Set(["body", "query", "params"]);

const validateRequest = (schema, source = "body") => {
  if (!VALIDATION_SOURCES.has(source)) {
    throw new TypeError(
      `Invalid validation source: ${source}. Expected body, query, or params.`,
    );
  }

  return (req, res, next) => {
    const result = schema.safeParse(req[source]);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        message: "Request validation failed.",
        errors: result.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    if (source === "body") {
      req.body = result.data;
    } else {
      req.validated = req.validated || {};
      req.validated[source] = result.data;
    }

    return next();
  };
};

export default validateRequest;
