unit UnitAdicionais.Model;

interface

uses

{$IFDEF PORTALORM}
  UnitPortalORM.Model;
{$ELSE}
  UnitBancoDeDados.Model;
{$ENDIF}

type

  [TNomeTabela('ADICIONAIS', 'ADI_CODIGO')]
  TAdicionais = class(TTabela)
    function jaExiste: Boolean;

  private
    FCodigo: integer;
    FNome, FEstado: string;
    FValor: Currency;
    [JSONMarshalled(False)]
    FCodigoCategoria: integer;

  public
    [TCampo('ADI_CODIGO', 'INTEGER NOT NULL PRIMARY KEY')]
    property Codigo: integer read FCodigo write FCodigo;

    [TCampo('ADI_NOME', 'VARCHAR(100)')]
    property Nome: string read FNome write FNome;

    [TCampo('ADI_VALOR', 'NUMERIC(12,4)')]
    property Valor: Currency read FValor write FValor;

    [TCampo('ADI_ESTADO', 'VARCHAR(50)')]
    property Estado: string read FEstado write FEstado;

    // só para pegar o valor
    [JSONMarshalled(False)]
    property CodigoCategoria: integer read FCodigoCategoria write FCodigoCategoria;


  end;

implementation

uses
  UnitDatabase,
  UnitConnection.Model.Interfaces,
  System.SysUtils;

function TAdicionais.jaExiste: Boolean;      // vai verificar e retornar true ou false
                                             // se existir algum registro igual
var
  Query: iQuery;
begin
  Query := TDatabase.Query;
  Query.Clear;
  Query.Add('SELECT 1 FROM ADICIONAIS');
  Query.Add('WHERE UPPER(ADI_NOME) = :NOME');
  Query.Add('AND ADI_CODIGO <> :CODIGO');
  Query.AddParam('NOME', Self.Nome.Trim.ToUpper);
  Query.AddParam('CODIGO', Self.Codigo);
  Query.Open;

  Result := not Query.DataSet.IsEmpty;
end;

end.
