const openapi = {
  "openapi": "3.1.0",
  "info": {
    "title": "DSA Event Ticketing API",
    "description": "In-memory event, ticket tier, booking, payment, and cancellation API.",
    "version": "1.0.0"
  },
  "servers": [
    {
      "url": "http://localhost:3000",
      "description": "Local development server"
    }
  ],
  "tags": [
    {
      "name": "Events"
    },
    {
      "name": "Bookings"
    },
    {
      "name": "Health"
    }
  ],
  "paths": {
    "/openapi.json": {
      "get": {
        "tags": [
          "Health"
        ],
        "summary": "Get the OpenAPI specification",
        "operationId": "getOpenApiSpecification",
        "responses": {
          "200": {
            "description": "OpenAPI 3.1 specification",
            "content": {
              "application/json": {
                "schema": {
                  "type": "object"
                }
              }
            }
          }
        }
      }
    },
    "/health": {
      "get": {
        "tags": [
          "Health"
        ],
        "summary": "Check server health",
        "operationId": "getHealth",
        "responses": {
          "200": {
            "description": "Server is healthy",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Health"
                }
              }
            }
          }
        }
      }
    },
    "/api/events": {
      "post": {
        "tags": [
          "Events"
        ],
        "summary": "Create an event",
        "operationId": "createEvent",
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/CreateEventRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "Created event",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Event"
                }
              }
            }
          },
          "400": {
            "$ref": "#/components/responses/BadRequest"
          },
          "413": {
            "$ref": "#/components/responses/PayloadTooLarge"
          },
          "500": {
            "$ref": "#/components/responses/InternalServerError"
          }
        }
      },
      "get": {
        "tags": [
          "Events"
        ],
        "summary": "Search published events",
        "operationId": "searchEvents",
        "parameters": [
          {
            "$ref": "#/components/parameters/Q"
          },
          {
            "$ref": "#/components/parameters/City"
          },
          {
            "$ref": "#/components/parameters/From"
          },
          {
            "$ref": "#/components/parameters/To"
          },
          {
            "$ref": "#/components/parameters/MaxPriceCents"
          },
          {
            "$ref": "#/components/parameters/OnlyAvailable"
          },
          {
            "$ref": "#/components/parameters/Sort"
          }
        ],
        "responses": {
          "200": {
            "description": "Matching published events",
            "content": {
              "application/json": {
                "schema": {
                  "type": "array",
                  "items": {
                    "$ref": "#/components/schemas/EventSummary"
                  }
                }
              }
            }
          },
          "400": {
            "$ref": "#/components/responses/BadRequest"
          },
          "500": {
            "$ref": "#/components/responses/InternalServerError"
          }
        }
      }
    },
    "/api/events/{id}/tiers": {
      "post": {
        "tags": [
          "Events"
        ],
        "summary": "Add a ticket tier",
        "operationId": "addTicketTier",
        "parameters": [
          {
            "$ref": "#/components/parameters/EventId"
          }
        ],
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/CreateTierRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "Created ticket tier",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Tier"
                }
              }
            }
          },
          "400": {
            "$ref": "#/components/responses/BadRequest"
          },
          "404": {
            "$ref": "#/components/responses/NotFound"
          },
          "413": {
            "$ref": "#/components/responses/PayloadTooLarge"
          },
          "500": {
            "$ref": "#/components/responses/InternalServerError"
          }
        }
      }
    },
    "/api/events/{id}/publish": {
      "post": {
        "tags": [
          "Events"
        ],
        "summary": "Publish an event",
        "operationId": "publishEvent",
        "parameters": [
          {
            "$ref": "#/components/parameters/EventId"
          }
        ],
        "responses": {
          "200": {
            "description": "Published event",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Event"
                }
              }
            }
          },
          "400": {
            "$ref": "#/components/responses/BadRequest"
          },
          "404": {
            "$ref": "#/components/responses/NotFound"
          },
          "409": {
            "$ref": "#/components/responses/Conflict"
          },
          "413": {
            "$ref": "#/components/responses/PayloadTooLarge"
          },
          "500": {
            "$ref": "#/components/responses/InternalServerError"
          }
        }
      }
    },
    "/api/bookings": {
      "post": {
        "tags": [
          "Bookings"
        ],
        "summary": "Create a ticket booking",
        "operationId": "createBooking",
        "parameters": [
          {
            "$ref": "#/components/parameters/UserId"
          }
        ],
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/CreateBookingRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "Pending booking",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Booking"
                }
              }
            }
          },
          "400": {
            "$ref": "#/components/responses/BadRequest"
          },
          "404": {
            "$ref": "#/components/responses/NotFound"
          },
          "409": {
            "$ref": "#/components/responses/Conflict"
          },
          "413": {
            "$ref": "#/components/responses/PayloadTooLarge"
          },
          "500": {
            "$ref": "#/components/responses/InternalServerError"
          }
        }
      }
    },
    "/api/bookings/{reference}/pay": {
      "post": {
        "tags": [
          "Bookings"
        ],
        "summary": "Pay for a booking",
        "operationId": "payBooking",
        "parameters": [
          {
            "$ref": "#/components/parameters/BookingReference"
          },
          {
            "$ref": "#/components/parameters/UserId"
          }
        ],
        "requestBody": {
          "required": false,
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/PayBookingRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "Paid booking",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Booking"
                }
              }
            }
          },
          "400": {
            "$ref": "#/components/responses/BadRequest"
          },
          "402": {
            "$ref": "#/components/responses/PaymentDeclined"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          },
          "404": {
            "$ref": "#/components/responses/NotFound"
          },
          "409": {
            "$ref": "#/components/responses/Conflict"
          },
          "413": {
            "$ref": "#/components/responses/PayloadTooLarge"
          },
          "500": {
            "$ref": "#/components/responses/InternalServerError"
          }
        }
      }
    },
    "/api/bookings/{reference}/cancel": {
      "post": {
        "tags": [
          "Bookings"
        ],
        "summary": "Cancel an unpaid booking",
        "operationId": "cancelBooking",
        "parameters": [
          {
            "$ref": "#/components/parameters/BookingReference"
          },
          {
            "$ref": "#/components/parameters/UserId"
          }
        ],
        "responses": {
          "200": {
            "description": "Cancelled booking",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Booking"
                }
              }
            }
          },
          "400": {
            "$ref": "#/components/responses/BadRequest"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          },
          "404": {
            "$ref": "#/components/responses/NotFound"
          },
          "409": {
            "$ref": "#/components/responses/Conflict"
          },
          "413": {
            "$ref": "#/components/responses/PayloadTooLarge"
          },
          "500": {
            "$ref": "#/components/responses/InternalServerError"
          }
        }
      }
    }
  },
  "components": {
    "parameters": {
      "EventId": {
        "name": "id",
        "in": "path",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1
        }
      },
      "BookingReference": {
        "name": "reference",
        "in": "path",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1
        }
      },
      "UserId": {
        "name": "x-user-id",
        "in": "header",
        "required": true,
        "description": "The attendee making or owning the booking.",
        "schema": {
          "type": "string",
          "minLength": 1
        }
      },
      "Q": {
        "name": "q",
        "in": "query",
        "schema": {
          "type": "string"
        },
        "description": "Matches event title or venue."
      },
      "City": {
        "name": "city",
        "in": "query",
        "schema": {
          "type": "string"
        }
      },
      "From": {
        "name": "from",
        "in": "query",
        "schema": {
          "type": "string"
        }
      },
      "To": {
        "name": "to",
        "in": "query",
        "schema": {
          "type": "string"
        }
      },
      "MaxPriceCents": {
        "name": "maxPriceCents",
        "in": "query",
        "schema": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        }
      },
      "OnlyAvailable": {
        "name": "onlyAvailable",
        "in": "query",
        "schema": {
          "type": "boolean"
        }
      },
      "Sort": {
        "name": "sort",
        "in": "query",
        "schema": {
          "type": "string",
          "enum": [
            "date",
            "price",
            "availability"
          ],
          "default": "date"
        }
      }
    },
    "schemas": {
      "Health": {
        "type": "object",
        "required": [
          "status"
        ],
        "properties": {
          "status": {
            "type": "string",
            "enum": [
              "ok"
            ]
          }
        }
      },
      "CreateEventRequest": {
        "type": "object",
        "required": [
          "title",
          "city",
          "venue",
          "date"
        ],
        "properties": {
          "title": {
            "type": "string",
            "minLength": 1
          },
          "city": {
            "type": "string",
            "minLength": 1
          },
          "venue": {
            "type": "string",
            "minLength": 1
          },
          "date": {
            "type": "string",
            "example": "2026-12-05"
          }
        }
      },
      "Event": {
        "type": "object",
        "required": [
          "id",
          "title",
          "city",
          "venue",
          "date",
          "published"
        ],
        "properties": {
          "id": {
            "type": "string"
          },
          "title": {
            "type": "string"
          },
          "city": {
            "type": "string"
          },
          "venue": {
            "type": "string"
          },
          "date": {
            "type": "string",
            "example": "2026-12-05"
          },
          "published": {
            "type": "boolean"
          }
        }
      },
      "CreateTierRequest": {
        "type": "object",
        "required": [
          "name",
          "priceCents",
          "capacity"
        ],
        "properties": {
          "name": {
            "type": "string",
            "minLength": 1
          },
          "priceCents": {
            "type": "integer",
            "minimum": 0,
            "maximum": 9007199254740991
          },
          "capacity": {
            "type": "integer",
            "minimum": 1,
            "maximum": 9007199254740991
          }
        }
      },
      "Tier": {
        "type": "object",
        "required": [
          "id",
          "eventId",
          "name",
          "priceCents",
          "capacity",
          "sold",
          "seatsLeft"
        ],
        "properties": {
          "id": {
            "type": "string"
          },
          "eventId": {
            "type": "string"
          },
          "name": {
            "type": "string"
          },
          "priceCents": {
            "type": "integer",
            "minimum": 0
          },
          "capacity": {
            "type": "integer",
            "minimum": 1
          },
          "sold": {
            "type": "integer",
            "minimum": 0
          },
          "seatsLeft": {
            "type": "integer",
            "minimum": 0
          }
        }
      },
      "EventSummary": {
        "type": "object",
        "required": [
          "id",
          "title",
          "city",
          "venue",
          "date",
          "startsAt",
          "published",
          "status",
          "tiers",
          "tierCount",
          "cheapestPriceCents",
          "minPriceCents",
          "seatsLeft"
        ],
        "properties": {
          "id": {
            "type": "string"
          },
          "title": {
            "type": "string"
          },
          "city": {
            "type": "string"
          },
          "venue": {
            "type": "string"
          },
          "date": {
            "type": "string"
          },
          "startsAt": {
            "type": "string"
          },
          "published": {
            "type": "boolean"
          },
          "status": {
            "type": "string",
            "enum": [
              "draft",
              "published"
            ]
          },
          "tiers": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/Tier"
            }
          },
          "tierCount": {
            "type": "integer",
            "minimum": 0
          },
          "cheapestPriceCents": {
            "type": [
              "integer",
              "null"
            ],
            "minimum": 0
          },
          "minPriceCents": {
            "type": [
              "integer",
              "null"
            ],
            "minimum": 0
          },
          "seatsLeft": {
            "type": "integer",
            "minimum": 0
          }
        }
      },
      "CreateBookingRequest": {
        "type": "object",
        "required": [
          "tierId",
          "quantity"
        ],
        "properties": {
          "tierId": {
            "type": "string",
            "minLength": 1
          },
          "quantity": {
            "type": "integer",
            "minimum": 1,
            "maximum": 10
          }
        }
      },
      "PayBookingRequest": {
        "type": "object",
        "properties": {
          "paymentToken": {
            "type": "string",
            "description": "Use tok_declined to decline the mock payment."
          },
          "decline": {
            "type": "boolean",
            "description": "A convenience flag that selects the declined mock token."
          }
        }
      },
      "Booking": {
        "type": "object",
        "required": [
          "reference",
          "eventId",
          "tierId",
          "quantity",
          "totalCents",
          "status",
          "createdAt"
        ],
        "properties": {
          "reference": {
            "type": "string"
          },
          "eventId": {
            "type": "string"
          },
          "tierId": {
            "type": "string"
          },
          "quantity": {
            "type": "integer",
            "minimum": 1,
            "maximum": 10
          },
          "totalCents": {
            "type": "integer",
            "minimum": 0
          },
          "status": {
            "type": "string",
            "enum": [
              "pending",
              "paid",
              "cancelled",
              "refunded",
              "checked_in"
            ]
          },
          "createdAt": {
            "type": "string",
            "format": "date-time"
          },
          "paidAt": {
            "type": "string",
            "format": "date-time"
          },
          "cancelledAt": {
            "type": "string",
            "format": "date-time"
          }
        }
      },
      "Error": {
        "type": "object",
        "required": [
          "error"
        ],
        "properties": {
          "error": {
            "type": "object",
            "required": [
              "code",
              "message"
            ],
            "properties": {
              "code": {
                "type": "string"
              },
              "message": {
                "type": "string"
              }
            }
          }
        }
      }
    },
    "responses": {
      "BadRequest": {
        "description": "Malformed JSON or invalid request data (BAD_REQUEST or VALIDATION).",
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/Error"
            }
          }
        }
      },
      "PaymentDeclined": {
        "description": "Mock payment was declined (PAYMENT_DECLINED); the booking remains pending.",
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/Error"
            }
          }
        }
      },
      "Forbidden": {
        "description": "The caller does not own the booking (FORBIDDEN).",
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/Error"
            }
          }
        }
      },
      "NotFound": {
        "description": "The event, ticket tier, or booking was not found (NOT_FOUND).",
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/Error"
            }
          }
        }
      },
      "Conflict": {
        "description": "Inventory or booking state conflict (SOLD_OUT, INVALID_STATE, INVALID_TRANSITION, or CONFLICT).",
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/Error"
            }
          }
        }
      },
      "PayloadTooLarge": {
        "description": "The JSON request body exceeded 1 MiB (PAYLOAD_TOO_LARGE).",
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/Error"
            }
          }
        }
      },
      "InternalServerError": {
        "description": "Unexpected server error (INTERNAL_SERVER_ERROR).",
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/Error"
            }
          }
        }
      }
    }
  }
};

export { openapi };
export default openapi;
