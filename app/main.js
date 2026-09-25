import process from "node:process"
import util from "node:util"
import fs from "node:fs"
import bencode from "bencode"
import sha1 from "crypto-js/sha1.js"

function encodeBencode(input)
{
  let povratnaVrednost = ""

}

// Examples:
// - decodeBencode("5:hello") -> "hello"
// - decodeBencode("10:hello12345") -> "hello12345"
function decodeBencode(bencodedValue) {

  function decodeInt()
  {
    const krajBroja = bencodedValue.indexOf("e")
    const neparsiraniBroj = bencodedValue.slice(1, krajBroja)
    const broj = parseInt(neparsiraniBroj)
    bencodedValue = bencodedValue.slice(krajBroja + 1)
    return broj
  }

  function decodeString()
  {
    const pocetakStringa = bencodedValue.indexOf(":")
    const duzinaNeparsirana = bencodedValue.slice(0, pocetakStringa)
    const duzinaStringa = parseInt(duzinaNeparsirana)
    const trazeniString = bencodedValue.slice(pocetakStringa+1, pocetakStringa + duzinaStringa + 1)
    bencodedValue = bencodedValue.slice(pocetakStringa + duzinaStringa + 1)
    return trazeniString
  }

  function decodeList()
  {
    const razdvojeniElementi = []
    bencodedValue = bencodedValue.slice(1)
    while (bencodedValue[0] !== "e")
    {
      if(bencodedValue[0] === "i")
      {
        razdvojeniElementi.push(decodeInt())
      }else if(!isNaN(parseInt(bencodedValue[0])))
      {
        razdvojeniElementi.push(decodeString())
      }else if(bencodedValue[0] === "l")
      {
        razdvojeniElementi.push(decodeList())
      }else if(bencodedValue[0] === "d")
      {
        razdvojeniElementi.push(decodeDict())
      }else
      {
        throw new Error("Invalid bencoded value")
      }
    }

    bencodedValue = bencodedValue.slice(1)

    return razdvojeniElementi
  }

  function decodeDict()
  {
    const razdvojeniElementi = {}
    bencodedValue = bencodedValue.slice(1)
    while (bencodedValue[0] !== "e")
    {
      const kljuc = decodeString()

      if(bencodedValue[0] === "i")
      {
        razdvojeniElementi[kljuc] = decodeInt()
      }else if(!isNaN(parseInt(bencodedValue[0])))
      {
        razdvojeniElementi[kljuc] = decodeString()
      }else if(bencodedValue[0] === "l")
      {
        razdvojeniElementi[kljuc] = decodeList()
      }else if(bencodedValue[0] === "d")
      {
        razdvojeniElementi[kljuc] = decodeDict()
      }else
      {
        throw new Error("Invalid bencoded value")
      }
    }

    bencodedValue = bencodedValue.slice(1)

    return razdvojeniElementi
  }

  if (bencodedValue[0] === "i") {
  return decodeInt()
  } else if (bencodedValue[0] === "l") {
    return decodeList()
  } else if (bencodedValue[0] === "d") {
    return decodeDict()
  } else if (!isNaN(parseInt(bencodedValue[0]))) {
    return decodeString()
  } else {
    throw new Error("Invalid bencoded value")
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
  } else if (command === "info") {
		const file = fs.readFileSync(process.argv[3], { encoding: "latin1" })
		const data = decodeBencode(file)
    const info = data.info
    encodeBencode(info)
    console.log(info)
    // if(file.constructor == Object)
    // {
    //   console.log("GAS")
    // }
	}
   else {
    throw new Error(`Unknown command ${command}`);
  }
}

main();
