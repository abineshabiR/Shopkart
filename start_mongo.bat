@echo off
echo Running start_mongo.bat...
echo Execution Time: %DATE% %TIME% > "E:\Shortkart vs\ShopKart_Shipments_Fixed\shopkart\start_mongo_output.txt"
whoami >> "E:\Shortkart vs\ShopKart_Shipments_Fixed\shopkart\start_mongo_output.txt" 2>&1
echo Attempting net start MongoDB... >> "E:\Shortkart vs\ShopKart_Shipments_Fixed\shopkart\start_mongo_output.txt"
net start MongoDB >> "E:\Shortkart vs\ShopKart_Shipments_Fixed\shopkart\start_mongo_output.txt" 2>&1
echo ErrorLevel: %ERRORLEVEL% >> "E:\Shortkart vs\ShopKart_Shipments_Fixed\shopkart\start_mongo_output.txt"
echo Done. >> "E:\Shortkart vs\ShopKart_Shipments_Fixed\shopkart\start_mongo_output.txt"
type "E:\Shortkart vs\ShopKart_Shipments_Fixed\shopkart\start_mongo_output.txt"
pause
