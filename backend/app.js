// const http = require('http');

// http.createServer((req, res) => {
//     // 1. Wrap the Promise inside a function to accept parameters
//     const myFunction = (params) => {
//         return new Promise((returnData) => {
//             const randomNo = 1; // Generates a number between 0 and 1
//             const success = randomNo > params.num;
//             //throw new Error("No data provided");
//             if (success) {
//                 // 2. Use resolve for the success path
//                 returnData(randomNo + ' is greater than ' + params.num);
//             } else {
//                 // 3. Use reject for the error path, passing an Error object
//                 returnData(randomNo + ' is less than ' + params.num);
//             }

//         });
//     };

//     const param = {
//         num: 5 // 4. Changed to 0.5 so the condition can actually evaluate to true
//     };

//     // 5. Call the function that returns the Promise
//     myFunction(param)
//         .then(result => {
//             res.writeHead(200, { 'Content-Type': 'application/json' })
//             res.end(JSON.stringify({
//                 'success': true,
//                 'msg': 'calucaltion sucess',
//                 'data': result

//             }))
//         }
//         )
//         .catch(error => {
//             res.writeHead(400, { 'Content-Type': 'application/json' })
//             res.end(JSON.stringify({
//                 'success': false,
//                 'msg':error.message,
//                 'data': null

//             }))
//         });

// }).listen(8000, () => {
//     console.log('Server running on http://localhost:8000');
// });

const express = require('express');
const dotenv = require('dotenv');
const { Op } = require('sequelize');
const database = require('./Config/db');
const cors = require('cors');
const authRoutes = require('./Routes/AuthRoutes');
const menuRoutes = require('./Routes/MenuRoutes');
const roleRoutes = require('./Routes/RoleRoutes');
const menuPermissionRoutes = require('./Routes/MenuPermissionRoutes');
const Menu = require('./Models/Menu');
const Role = require('./Models/Role');
const RoleMenuPermission = require('./Models/RoleMenuPermission');
const RevokedToken = require('./Models/RevokedToken');
const {
  seedDefaultMenus,
  migrateLegacyPermissionColumns,
  seedDefaultPermissions
} = require('./Utils/seedMenus');

// 1. Load environment variables first
dotenv.config();

const app = express();
app.use(cors({
    origin: 'http://localhost:4200', // Specifically allow your Angular/frontend port
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], // Allowed HTTP methods
    allowedHeaders: ['Content-Type', 'Authorization'] // Allowed headers (important for your JWT)
}));
// 2. CRITICAL: Add this middleware to parse incoming JSON data!
app.use(express.json());

// 3. Mount routes
app.use('/auth', authRoutes);
app.use('/menu', menuRoutes);
app.use('/role', roleRoutes);
app.use('/menu-permission', menuPermissionRoutes);

// 4. Server port
const port = 8080;

// 5. Sync database and start server
database.authenticate()
  .then(async () => {
    await Menu.sync();
    await Role.sync();
    await RoleMenuPermission.sync();
    await RevokedToken.sync();
    await RevokedToken.destroy({
      where: {
        expiresAt: { [Op.lt]: new Date() }
      }
    });
    await migrateLegacyPermissionColumns();
    await seedDefaultMenus();
    await seedDefaultPermissions();
    console.log("Database tables synced");
    app.listen(port, () => {
      console.log(`App listening at http://localhost:${port}`);
    });
  })
  .catch((err) => {
    console.error("Failed to sync database:", err);
  });