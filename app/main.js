const process = require("process");
const util = require("util");

// Examples:
// - decodeBencode("5:hello") -> "hello"
// - decodeBencode("10:hello12345") -> "hello12345"
function decodeBencode(bencodedValue) {
  // Check if the first character is a digit
  if (!isNaN(bencodedValue[0])) {
    const firstColonIndex = bencodedValue.indexOf(":");
    if (firstColonIndex === -1) {
      throw new Error("Invalid encoded value");
    }
    return bencodedValue.substr(firstColonIndex + 1);
  }else if(bencodedValue[0] == 'i' && bencodedValue[bencodedValue.length - 1] == 'e')
  {
    return +bencodedValue.slice(1, -1)
  }
  else if(bencodedValue[0] == 'l' && bencodedValue[bencodedValue.length - 1] == 'e')
  {
    const razdvojeniElementi = []
    let elementi = bencodedValue.slice(1, -1)
    while (elementi.includes(":") || elementi.includes("i"))
    {
      // l5:helloi52ee
      if(elementi[0] == "i")
      {
        const krajBroja = elementi.indexOf("e")
        const neparsiraniBroj = elementi.slice(1, krajBroja)
        const broj = parseInt(neparsiraniBroj)
        razdvojeniElementi.push(broj)
        elementi = elementi.slice(krajBroja + 1)
      }else if(!isNaN(parseInt(elementi[0])))
      {
        const pocetakStringa = elementi.indexOf(":")
        const duzinaNeparsirana = elementi.slice(0, pocetakStringa)
        const duzinaStringa = parseInt(duzinaNeparsirana)
        const trazeniString = elementi.slice(pocetakStringa+1, pocetakStringa + duzinaStringa + 1)
        razdvojeniElementi.push(trazeniString)
        elementi = elementi.slice(pocetakStringa + duzinaStringa + 1)
      }
    }
    return razdvojeniElementi
  }
  else if(bencodedValue[0] == 'd' && bencodedValue[bencodedValue.length - 1] == 'e')
  {
    // 3:foo3:bar5:helloi52e
    const razdvojeniElementi = []
    let elementi = bencodedValue.slice(1, -1)
    while(elementi.includes(":") || elementi.includes("i"))
    {
      const pocetakKljuca = elementi.indexOf(":")
      const duzinaKljuca = parseInt(elementi.slice(0, pocetakKljuca))
      const krajKljuca = pocetakKljuca + duzinaKljuca + 1
      const kljuc = elementi.slice(pocetakKljuca+1, krajKljuca)
      
      elementi = elementi.slice(krajKljuca)
      let vrednost
      if(elementi[0] == "i")
      {
        const krajBroja = elementi.indexOf("e")
        const neparsiraniBroj = elementi.slice(1, krajBroja)
        const broj = parseInt(neparsiraniBroj)
        vrednost = broj
        elementi = elementi.slice(krajBroja + 1)
      }else if(!isNaN(parseInt(elementi[0])))
      {
        const pocetakStringa = elementi.indexOf(":")
        const duzinaNeparsirana = elementi.slice(0, pocetakStringa)
        const duzinaStringa = parseInt(duzinaNeparsirana)
        const trazeniString = elementi.slice(pocetakStringa+1, pocetakStringa + duzinaStringa + 1)
        vrednost = trazeniString
        elementi = elementi.slice(pocetakStringa + duzinaStringa + 1)
      }

      razdvojeniElementi.push({[kljuc]: vrednost})
    }
    return razdvojeniElementi
  }
  else {
    throw new Error("Only strings are supported at the moment");
  }
}

function main() {
  const command = process.argv[2];

  // You can use print statements as follows for debugging, they'll be visible when running tests.
  console.error("Logs from your program will appear here!");

  // TODO: Uncomment the code below to pass the first stage
  if (command === "decode") {
    const bencodedValue = process.argv[3];
  
    // In JavaScript, there's no need to manually convert bytes to string for printing
    // because JS doesn't distinguish between bytes and strings in the same way Python does.
    console.log(JSON.stringify(decodeBencode(bencodedValue)));
  } else {
    throw new Error(`Unknown command ${command}`);
  }
}

main();
