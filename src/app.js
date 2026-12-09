const express = require('express');
const requestLogger = require('./middleware/requestLogger');
const identifyUser = require('./middleware/identifyUser');
const notFound = require('./middleware/notFound');
const errorHandler = require('./middleware/errorHandler');
const healthRoutes = require('./routes/healthRoutes');
const userRoutes = require('./routes/userRoutes');
const groupRoutes = require('./routes/groupRoutes');

const app = express();

// 1. Global middleware: runs for every request, in this order.
app.use(express.json({ limit: '50kb' }));
app.use(requestLogger);

// 2. Routes
app.use('/api/health', healthRoutes);
app.use('/api/users', userRoutes);                 // identifyUser applied per route inside
app.use('/api/groups', identifyUser, groupRoutes); // every group route needs a user

// 3. Unknown routes -> 404
app.use(notFound);

// 4. Error handler MUST be last: next(err) anywhere above jumps here.
app.use(errorHandler);

module.exports = app;
