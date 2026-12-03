const { Sequelize } = require('sequelize');
require('dotenv').config();

// Create a Sequelize instance instead of a raw mysql2 pool
const sequelize = new Sequelize(
    process.env.DB_NAME,
    process.env.DB_USER,
    process.env.DB_PASSWORD,
    {
        host: process.env.DB_HOST,
        dialect: 'mysql', // This tells Sequelize to use mysql2 under the hood
        logging: false 
    }
);

module.exports = sequelize;