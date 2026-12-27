# E-Commerce Store

A full-stack, single-vendor e-commerce application built with the MERN stack.

## Technology Stack

- MongoDB — database
- Express.js — backend web framework
- React — frontend library
- Node.js — JavaScript runtime
- JavaScript with ES Modules

## Project Goals

The application will provide:

- Customer registration and authentication
- Product catalog, search, filtering, and categories
- Shopping cart and checkout
- Order management and inventory tracking
- Role-based access control
- Administrative dashboard and analytics
- Automated testing and deployment

## Architecture

The backend will use a modular monolith with a layered architecture.

The frontend and backend will be maintained in separate directories:

- `client/` — React application
- `server/` — Node.js and Express API
- `docs/` — project documentation and architecture decisions

## Project Status

Development environment and initial repository setup.

## Development

### Prerequisites

- Node.js and npm
- MongoDB connection string
- A MongoDB deployment that supports transactions (required for database integration tests)

### Backend Setup

Open a terminal in the `server/` directory:

```bash
npm install
```

Create a `.env` file based on `.env.example` and configure the required environment variables:

- `MONGODB_URI` — MongoDB connection string for the application database.
- `JWT_ACCESS_SECRET` — a randomly generated secret containing at least 64 characters.
- `CLIENT_URL` — frontend origin, defaulting to `http://localhost:5173`.
- `MONGODB_TEST_URI` — connection string for the dedicated `ecommerce_store_test` database, used only by database integration tests.

Never commit `.env` or expose credentials and secrets.

### Running the Backend

Start the development server:

```bash
npm run dev
```

Start the application normally:

```bash
npm start
```

### Testing

Run the automated backend test suite:

```bash
npm test
```

Run the MongoDB transaction integration tests separately:

```bash
npm run test:database
```

The database integration tests require `MONGODB_TEST_URI` to point to a dedicated database named `ecommerce_store_test`. They must not use the application database. The test script validates the database name before connecting and cleans up only the records created by its tests.

### Environment Configuration

See `server/.env.example` for the available environment variables and their example values. Use separate databases and credentials for development, testing, and production.

## License

To be determined.
